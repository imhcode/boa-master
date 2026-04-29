/**
 * BY ONE AYO — Debate Engine (Main Orchestrator)
 * Ties together prompt building, LLM calls, state machine, and special events.
 * This is the primary entry point for driving a debate session.
 */

import type {
  AgentState,
  AgentConfig,
  UserState,
  SessionState,
  DebateMode,
  MessageType,
  MessageStrength,
  Turn,
} from '../types/debate.types';

import type { EngineConfig, TurnResult, EngineEvent, TurnContext, ActionEvent, StreamChunk } from './types';
import { DEFAULT_ENGINE_CONFIG, TensionEventType, AlignmentEventType, generateId } from './types';

import { createInitialState, applyEvent, shouldEndDebate, getState, getActiveAgents } from './state';
import { updateTension } from './tension';
import { updateAlignment } from './alignment';
import { calculateNextTurn } from './turn-order';
import {
  canAutoAttack,
  triggerAutoAttack,
  telegraphAutoAttack,
  autoAttackAftermath,
  canLastStand,
  lastStandPhase1Silence,
  lastStandPhase2TheStand,
  lastStandPhase3Eruption,
  lastStandPhase4Dust,
  getLastStandType,
} from './special-attacks';
import { applyMutualInfluence, checkCoalition, applyCoalitionAttack } from './influence';
import { updateHR, spikeHR } from './heart-rate';

import type { LLMConfig, LLMClient } from './llm-client';
import { createLLMClient } from './llm-client';

import type { PersonaConfig } from '../data/personas';
import { PERSONAS } from '../data/personas';

import {
  buildSystemPrompt,
  buildTurnPrompt,
  buildAutoAttackPrompt,
  buildLastStandPrompt,
  parseLLMResponse,
} from './prompts';
import type { LLMResponse, MessageHistoryItem, PromptContext } from './prompts';

import { createInitialRelations, updateSocialGraph } from './social-graph';
import { buildRoomContext, formatRoomContextForPrompt } from './room-context';
import { selectConcurrentAgents, resolveCollisions, addMentionLinks } from './concurrent-resolver';
import type { RoomContext, SocialRelation, RoomEventSnapshot, AgentMessageWithAwareness, ConcurrentConfig, RoomAwarenessEvent } from './room-awareness.types';
import { DEFAULT_CONCURRENT_CONFIG } from './room-awareness.types';

// ── Types ──

export interface AgentResponse {
  message: string;
  emotion: string;
  targets: string[];
  argumentStrength: 'strong' | 'medium' | 'weak';
  raw: string;
}

export interface DebateEngineConfig {
  engine: EngineConfig;
  llm: LLMConfig;
}

// ── DebateEngine ──

export class DebateEngine {
  private engineConfig: EngineConfig;
  private llm: LLMClient;
  private state: ReturnType<typeof createInitialState> | null = null;
  private messages: MessageHistoryItem[] = [];
  private turnHistory: Turn[] = [];
  private personaMap: Map<string, PersonaConfig> = new Map();
  private isPremium: boolean = false;
  private language: 'id' | 'en' = 'id';
  private socialGraph: SocialRelation[] = [];
  private roomEvents: RoomEventSnapshot[] = [];
  private selfDiscussionTurns: number = 0;
  private concurrentConfig: ConcurrentConfig = DEFAULT_CONCURRENT_CONFIG;
  private mentionCooldowns: Map<string, number> = new Map();

  constructor(config: DebateEngineConfig) {
    this.engineConfig = config.engine ?? DEFAULT_ENGINE_CONFIG;
    this.llm = createLLMClient(config.llm);
  }

  // ── Init ──

  /**
   * Initialize a new debate session with selected personas and topic.
   */
  init(
    personaIds: string[],
    topic: string,
    userPosition: string = '',
    mode: DebateMode = '1v1',
    isPremium: boolean = false,
    language: 'id' | 'en' = 'id',
  ): void {
    this.isPremium = isPremium;
    this.language = language;

    // Resolve personas
    const resolvedPersonas = personaIds.map(id => {
      const persona = PERSONAS.find(p => p.key === id || p.name === id);
      if (!persona) throw new Error(`Persona not found: ${id}`);
      return persona;
    });

    // Build persona map
    this.personaMap.clear();
    for (const p of resolvedPersonas) {
      this.personaMap.set(p.name, p);
    }

    // Build AgentConfig from PersonaConfig
    const agentConfigs: AgentConfig[] = resolvedPersonas.map(p => ({
      name: p.name,
      aggressiveness: p.aggressiveness / 100,
      patience: p.patience / 100,
      influence_power: p.influence_power / 100,
      style: p.style,
    }));

    // Create initial state
    this.state = createInitialState(agentConfigs, mode, topic);
    this.messages = [];

    // Initialize room awareness
    this.socialGraph = createInitialRelations(this.state.agents);
    this.roomEvents = [];
    this.selfDiscussionTurns = 0;
    this.mentionCooldowns = new Map();

    // If user provided an opening position, record it
    if (userPosition) {
      this.messages.push({ role: 'user', message: userPosition });
    }
  }

  // ── Process User Message ──

  /**
   * Main entry point for user input.
   * Records user message, updates state, selects next agent, generates response,
   * checks for special events, and returns the full TurnResult.
   */
  async processUserMessage(
    text: string,
    typingSpeed?: number,
    action?: 'counter' | 'defend' | 'calm' | 'walk_out',
    targetAgentId?: string,
  ): Promise<TurnResult> {
    if (!this.state) throw new Error('Engine not initialized');

    // 1. Record user message
    this.messages.push({ role: 'user', message: text });

    // Reset self-discussion counter on user message
    this.selfDiscussionTurns = 0;

    // 2. Build input metrics from typing speed
    const metrics = {
      typingSpeed: typingSpeed ?? 0,
      hesitations: 0,
      corrections: 0,
      timeSinceLastAction: Date.now() - this.state.user.lastInputAt,
    };

    // 3. Determine action type
    let eventType: ActionEvent['type'];
    let messageStrength: 'strong' | 'weak' | 'none' = 'none';

    if (action === 'walk_out') {
      eventType = 'walk_out';
    } else if (action === 'counter') {
      eventType = 'counter';
    } else if (action === 'defend') {
      eventType = 'defend';
    } else if (action === 'calm') {
      eventType = 'calm';
    } else {
      eventType = 'message';
      // Simple heuristic: longer messages with specific claims = stronger
      messageStrength = text.length > 100 ? 'strong' : text.length > 30 ? 'none' : 'weak';
    }

    // 4. Build turn context for mentions
    const context: TurnContext = {
      mentions: this.extractMentions(text),
      currentMessage: text,
    };

    // 5. Apply user action
    const targetId = targetAgentId ?? this.state.agents[0]?.id;
    const event: ActionEvent = {
      type: eventType,
      targetAgent: targetId,
      messageStrength,
      metrics,
      context,
    };

    const result = applyEvent(this.state, event, this.engineConfig);
    this.state = result.state;

    // 6. Check walk_out immediate end
    if (eventType === 'walk_out') {
      const endCheck = shouldEndDebate(this.state, this.engineConfig);
      return {
        type: 'ended',
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: [...(result.events ?? []), ...(endCheck.ended ? [{ type: 'phase_change' as const, old: this.state.session.phase, new: 'end' as const }] : [])],
      };
    }

    // 7. Select next agent
    const activeAgents = getActiveAgents(this.state.agents);
    const nextAgent = calculateNextTurn(
      activeAgents,
      this.state.session.activeAgent,
      this.state.mode,
      context,
      this.engineConfig,
    );

    if (!nextAgent) {
      // No agent available — debate ends
      return {
        type: 'ended',
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: result.events,
      };
    }

    // 8. Generate agent response
    const agentResponse = await this.generateAgentResponse(nextAgent);

    // 9. Record agent message
    this.messages.push({
      role: 'agent',
      name: nextAgent.name,
      message: agentResponse.message,
    });

    // 8b. Handle concurrent agents (room awareness)
    const roomCtx = buildRoomContext(
      this.state.agents, this.state.user, this.state.session,
      this.state.topic, this.messages, this.socialGraph, this.roomEvents,
    );
    const concurrentAgents = selectConcurrentAgents(
      nextAgent, this.state.agents, roomCtx,
      this.concurrentConfig, this.selfDiscussionTurns,
    );
    let concurrentResponses: AgentMessageWithAwareness[] = [];
    if (concurrentAgents.length > 1) {
      // Generate responses for non-primary agents in parallel
      const secondaryAgents = concurrentAgents.filter(a => a.id !== nextAgent.id);
      const promises = secondaryAgents.map(a => this.generateAgentResponseWithAwareness(a, roomCtx));
      concurrentResponses = await Promise.all(promises);

      // Resolve collisions
      const allResponses = [
        { ...agentResponse, intent: 'neutral' as const },
        ...concurrentResponses,
      ];
      const { responses: resolved, clashes } = resolveCollisions(allResponses, this.concurrentConfig);

      // Record concurrent agent messages
      for (const resp of concurrentResponses) {
        const respAgent = secondaryAgents.find(a => a.name === resp.mentions?.[0] || a.id === concurrentAgents.find(ca => ca.id !== nextAgent.id)?.id);
        if (respAgent) {
          this.messages.push({
            role: 'agent',
            name: respAgent.name,
            message: resp.message,
          });
          this.updateAfterAgentTurn(respAgent, resp);
        }
      }

      // Track self-discussion
      this.selfDiscussionTurns++;

      // Create room events for mentions and clashes
      for (const clash of clashes) {
        this.roomEvents.push({
          type: 'clash_between_agents',
          agents: [clash.agent1, clash.agent2],
          turn: this.state.session.turn,
          description: `${clash.agent1} and ${clash.agent2} clashed on ${clash.topic}`,
        });
      }
    }

    // 10. Update state after agent turn
    this.updateAfterAgentTurn(nextAgent, agentResponse);

    // 11. Check for special events
    const specialEvents = this.checkSpecialEvents();

    // 12. Check end conditions
    const endCheck = shouldEndDebate(this.state, this.engineConfig);
    if (endCheck.ended) {
      return {
        type: 'ended',
        agent: nextAgent,
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: [...(result.events ?? []), ...specialEvents],
        message: agentResponse.message,
      };
    }

    // 13. Check for special event types
    if (specialEvents.some(e => e.type === 'coalition')) {
      return {
        type: 'coalition',
        agent: nextAgent,
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: [...(result.events ?? []), ...specialEvents],
        message: agentResponse.message,
      };
    }

    if (specialEvents.some(e => e.type === 'auto_attack' || e.type === 'auto_attack_telegraph')) {
      return {
        type: 'auto_attack',
        agent: nextAgent,
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: [...(result.events ?? []), ...specialEvents],
        message: agentResponse.message,
      };
    }

    if (specialEvents.some(e => e.type === 'last_stand')) {
      return {
        type: 'last_stand',
        agent: nextAgent,
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: [...(result.events ?? []), ...specialEvents],
        message: agentResponse.message,
      };
    }

    return {
      type: 'normal',
      agent: nextAgent,
      agents: this.state.agents,
      user: this.state.user,
      session: this.state.session,
      events: [...(result.events ?? []), ...specialEvents],
      message: agentResponse.message,
    };
  }

  // ── Process User Message (Streaming Variant) ──

  /**
   * Streaming variant of processUserMessage.
   * Yields StreamChunk events: first a 'meta' chunk with agent info,
   * then 'text' chunks as LLM tokens arrive, finally a 'done' chunk
   * with the full TurnResult including state updates.
   */
  async *processUserMessageStream(
    text: string,
    typingSpeed?: number,
    action?: 'counter' | 'defend' | 'calm' | 'walk_out',
    targetAgentId?: string,
  ): AsyncGenerator<StreamChunk> {
    if (!this.state) throw new Error('Engine not initialized');

    // 1-7: Same as processUserMessage (pre-compute state, select agent)
    this.messages.push({ role: 'user', message: text });

    const metrics = {
      typingSpeed: typingSpeed ?? 0,
      hesitations: 0,
      corrections: 0,
      timeSinceLastAction: Date.now() - this.state.user.lastInputAt,
    };

    let eventType: ActionEvent['type'];
    let messageStrength: 'strong' | 'weak' | 'none' = 'none';

    if (action === 'walk_out') {
      eventType = 'walk_out';
    } else if (action === 'counter') {
      eventType = 'counter';
    } else if (action === 'defend') {
      eventType = 'defend';
    } else if (action === 'calm') {
      eventType = 'calm';
    } else {
      eventType = 'message';
      messageStrength = text.length > 100 ? 'strong' : text.length > 30 ? 'none' : 'weak';
    }

    const context: TurnContext = {
      mentions: this.extractMentions(text),
      currentMessage: text,
    };

    const targetId = targetAgentId ?? this.state.agents[0]?.id;
    const event: ActionEvent = {
      type: eventType,
      targetAgent: targetId,
      messageStrength,
      metrics,
      context,
    };

    const stateResult = applyEvent(this.state, event, this.engineConfig);
    this.state = stateResult.state;

    // walk_out → end immediately
    if (eventType === 'walk_out') {
      const endCheck = shouldEndDebate(this.state, this.engineConfig);
      yield {
        type: 'done',
        result: {
          type: 'ended',
          agents: this.state.agents,
          user: this.state.user,
          session: this.state.session,
          events: [...(stateResult.events ?? []), ...(endCheck.ended ? [{ type: 'phase_change' as const, old: this.state.session.phase, new: 'end' as const }] : [])],
        },
      };
      return;
    }

    // Select next agent
    const activeAgents = getActiveAgents(this.state.agents);
    const nextAgent = calculateNextTurn(
      activeAgents,
      this.state.session.activeAgent,
      this.state.mode,
      context,
      this.engineConfig,
    );

    if (!nextAgent) {
      yield {
        type: 'done',
        result: {
          type: 'ended',
          agents: this.state.agents,
          user: this.state.user,
          session: this.state.session,
          events: stateResult.events,
        },
      };
      return;
    }

    // Emit meta: agent info before streaming starts
    yield {
      type: 'meta',
      agent: nextAgent,
    };

    // Stream LLM response
    const persona = this.personaMap.get(nextAgent.name);
    if (!persona) throw new Error(`Persona config not found for: ${nextAgent.name}`);

    const promptContext: PromptContext = {
      session: this.state.session,
      user: this.state.user,
      agents: this.state.agents,
      topic: this.state.topic,
      mode: this.state.mode,
      lastMessages: this.messages,
      isPremium: this.isPremium,
      language: this.language,
    };

    const systemPrompt = buildSystemPrompt(persona, promptContext, this.engineConfig);
    const turnPrompt = buildTurnPrompt(persona, promptContext);

    let fullMessage = '';
    const stream = this.llm.generateStreamRaw(turnPrompt, systemPrompt);

    // Buffer all LLM tokens silently — don't stream raw JSON/reasoning to client
    for await (const chunk of stream) {
      fullMessage += chunk;
    }

    // Parse the JSON response to extract clean message
    const parsed = parseLLMResponse(fullMessage);

    // Stream only the clean message field to client (simulated streaming)
    const messageText = parsed.message;
    const chunkSize = 4;
    for (let i = 0; i < messageText.length; i += chunkSize) {
      yield {
        type: 'text' as const,
        chunk: messageText.slice(i, i + chunkSize),
        agentName: nextAgent.name,
      };
    }

    // Record agent message
    this.messages.push({
      role: 'agent',
      name: nextAgent.name,
      message: parsed.message,
    });

    // Update state after agent turn
    this.updateAfterAgentTurn(nextAgent, { ...parsed, raw: fullMessage });

    // Check special events + end conditions
    const specialEvents = this.checkSpecialEvents();
    const endCheck = shouldEndDebate(this.state, this.engineConfig);

    let resultType: TurnResult['type'] = 'normal';
    if (endCheck.ended) resultType = 'ended';
    else if (specialEvents.some(e => e.type === 'coalition')) resultType = 'coalition';
    else if (specialEvents.some(e => e.type === 'auto_attack' || e.type === 'auto_attack_telegraph')) resultType = 'auto_attack';
    else if (specialEvents.some(e => e.type === 'last_stand')) resultType = 'last_stand';

    yield {
      type: 'done',
      result: {
        type: resultType,
        agent: nextAgent,
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: [...(stateResult.events ?? []), ...specialEvents],
        message: parsed.message,
      },
    };
  }

  // ── Process Specific Agent Turn ──

  /**
   * Force a specific agent to take a turn.
   */
  async processTurn(agentId: string): Promise<TurnResult> {
    if (!this.state) throw new Error('Engine not initialized');

    const agent = this.state.agents.find(a => a.id === agentId);
    if (!agent) throw new Error(`Agent not found: ${agentId}`);

    const agentResponse = await this.generateAgentResponse(agent);

    this.messages.push({
      role: 'agent',
      name: agent.name,
      message: agentResponse.message,
    });

    this.updateAfterAgentTurn(agent, agentResponse);

    const specialEvents = this.checkSpecialEvents();
    const endCheck = shouldEndDebate(this.state, this.engineConfig);

    if (endCheck.ended) {
      return {
        type: 'ended',
        agent,
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: specialEvents,
        message: agentResponse.message,
      };
    }

    return {
      type: 'normal',
      agent,
      agents: this.state.agents,
      user: this.state.user,
      session: this.state.session,
      events: specialEvents,
      message: agentResponse.message,
    };
  }

  // ── Getters ──

  getSessionState(): SessionState | null {
    return this.state?.session ?? null;
  }

  getAgents(): AgentState[] {
    return this.state?.agents ?? [];
  }

  getMessages(): MessageHistoryItem[] {
    return [...this.messages];
  }

  getTurnHistory(): Turn[] {
    return [...this.turnHistory];
  }

  getUserState(): UserState | null {
    return this.state?.user ?? null;
  }

  isInitialized(): boolean {
    return this.state !== null;
  }

  // ── Private: Generate Agent Response via LLM ──

  private async generateAgentResponse(agent: AgentState): Promise<AgentResponse> {
    if (!this.state) throw new Error('Engine not initialized');

    const persona = this.personaMap.get(agent.name);
    if (!persona) throw new Error(`Persona config not found for: ${agent.name}`);

    const context: PromptContext = {
      session: this.state.session,
      user: this.state.user,
      agents: this.state.agents,
      topic: this.state.topic,
      mode: this.state.mode,
      lastMessages: this.messages,
      isPremium: this.isPremium,
      language: this.language,
    };

    const systemPrompt = buildSystemPrompt(persona, context, this.engineConfig);
    const turnPrompt = buildTurnPrompt(persona, context);

    const raw = await this.llm.generate(turnPrompt, systemPrompt);
    const parsed = parseLLMResponse(raw);

    return {
      ...parsed,
      raw,
    };
  }

  // ── Private: Generate Agent Response with Room Awareness ──

  private async generateAgentResponseWithAwareness(
    agent: AgentState,
    roomCtx: RoomContext,
  ): Promise<AgentMessageWithAwareness> {
    if (!this.state) throw new Error('Engine not initialized');

    const persona = this.personaMap.get(agent.name);
    if (!persona) throw new Error(`Persona config not found for: ${agent.name}`);

    const context: PromptContext = {
      session: this.state.session,
      user: this.state.user,
      agents: this.state.agents,
      topic: this.state.topic,
      mode: this.state.mode,
      lastMessages: this.messages,
      isPremium: this.isPremium,
      language: this.language,
      roomContext: roomCtx,
    };

    const systemPrompt = buildSystemPrompt(persona, context, this.engineConfig);
    const turnPrompt = buildTurnPrompt(persona, context);

    const raw = await this.llm.generate(turnPrompt, systemPrompt);
    const parsed = parseLLMResponse(raw);

    const awarenessResp: AgentMessageWithAwareness = {
      ...parsed,
      raw,
      mentions: parsed.mentions ?? [],
      replyTo: parsed.replyTo,
      intent: (parsed as any).intent ?? 'neutral',
    };

    // Add mention links based on social graph
    const withLinks = addMentionLinks(awarenessResp, this.socialGraph, this.concurrentConfig, this.mentionCooldowns);

    // Track room events from mentions
    if (withLinks.mentions && withLinks.mentions.length > 0) {
      for (const mentioned of withLinks.mentions) {
        this.roomEvents.push({
          type: 'agent_mention',
          agents: [agent.name, mentioned],
          turn: this.state.session.turn,
          description: `${agent.name} mentioned ${mentioned}`,
        });
        this.socialGraph = updateSocialGraph(this.socialGraph, {
          type: 'agent_mention',
          agents: [agent.name, mentioned],
          turn: this.state.session.turn,
          description: `${agent.name} mentioned ${mentioned}`,
        });
      }
    }

    return withLinks;
  }

  // ── Private: Generate Special Attack Response ──

  private async generateAutoAttackResponse(
    agent: AgentState,
    attackType: string,
  ): Promise<string> {
    if (!this.state) throw new Error('Engine not initialized');

    const persona = this.personaMap.get(agent.name);
    if (!persona) throw new Error(`Persona config not found for: ${agent.name}`);

    const context: PromptContext = {
      session: this.state.session,
      user: this.state.user,
      agents: this.state.agents,
      topic: this.state.topic,
      mode: this.state.mode,
      lastMessages: this.messages,
      isPremium: this.isPremium,
      language: this.language,
    };

    const systemPrompt = buildSystemPrompt(persona, context, this.engineConfig);
    const attackPrompt = buildAutoAttackPrompt(persona, attackType, context);

    const raw = await this.llm.generate(attackPrompt, systemPrompt);
    const parsed = parseLLMResponse(raw);
    return parsed.message;
  }

  private async generateLastStandResponse(
    agent: AgentState,
    standType: string,
  ): Promise<string> {
    if (!this.state) throw new Error('Engine not initialized');

    const persona = this.personaMap.get(agent.name);
    if (!persona) throw new Error(`Persona config not found for: ${agent.name}`);

    const context: PromptContext = {
      session: this.state.session,
      user: this.state.user,
      agents: this.state.agents,
      topic: this.state.topic,
      mode: this.state.mode,
      lastMessages: this.messages,
      isPremium: this.isPremium,
      language: this.language,
    };

    const systemPrompt = buildSystemPrompt(persona, context, this.engineConfig);
    const standPrompt = buildLastStandPrompt(persona, standType, context);

    const raw = await this.llm.generate(standPrompt, systemPrompt);
    const parsed = parseLLMResponse(raw);
    return parsed.message;
  }

  // ── Private: Update State After Agent Turn ──

  private updateAfterAgentTurn(agent: AgentState, response: AgentResponse): void {
    if (!this.state) return;

    // Update agent tension based on response strength
    let tensionEvent = TensionEventType.IGNORED;
    if (response.argumentStrength === 'strong') tensionEvent = TensionEventType.ATTACKED;
    else if (response.argumentStrength === 'medium') tensionEvent = TensionEventType.IGNORED;

    const tensionResult = updateTension(agent, tensionEvent, this.engineConfig);

    // Update alignment based on how the agent responds to the user
    let alignmentEvent = AlignmentEventType.ATTACKED;
    if (response.argumentStrength === 'weak') alignmentEvent = AlignmentEventType.VALIDATED;

    const alignmentResult = updateAlignment(agent, alignmentEvent, this.engineConfig);

    // Update agent in state
    this.state = {
      ...this.state,
      agents: this.state.agents.map(a => {
        if (a.id !== agent.id) return a;
        return {
          ...a,
          tension: tensionResult.tension,
          alignment: alignmentResult.alignment,
          mode: alignmentResult.mode,
        };
      }),
      session: {
        ...this.state.session,
        activeAgent: agent.id,
        phase: 'user_turn' as const,
      },
    };

    // Apply mutual influence between agents
    this.state = {
      ...this.state,
      agents: applyMutualInfluence(this.state.agents, this.engineConfig),
    };

    // Record turn in history
    const strengthMap: Record<string, MessageStrength> = {
      strong: 'high',
      medium: 'medium',
      weak: 'low',
    };

    const typeMap: Record<string, MessageType> = {
      furious: 'attack',
      disgusted: 'attack',
      angry: 'attack',
      cold_fury: 'attack',
      devastating: 'attack',
      righteous: 'attack',
      desperate: 'attack',
      defiant: 'attack',
      bitter: 'attack',
      cold: 'neutral',
      skeptical: 'attack',
      frustrated: 'attack',
      impressed: 'support',
      curious: 'question',
      amused: 'neutral',
      calm: 'neutral',
      excited: 'support',
      disappointed: 'defend',
      neutral: 'neutral',
    };

    const turn: Turn = {
      id: generateId(),
      debateId: '',
      role: agent.name,
      message: response.message,
      type: typeMap[response.emotion] ?? 'neutral',
      strength: strengthMap[response.argumentStrength] ?? 'medium',
      clash: tensionResult.state === 'heated',
    };

    this.turnHistory.push(turn);
  }

  // ── Private: Check Special Events ──

  private checkSpecialEvents(): EngineEvent[] {
    if (!this.state) return [];

    const events: EngineEvent[] = [];
    const now = Date.now();
    const { agents, user, session } = this.state;

    // Check coalition
    const coalition = checkCoalition(agents, this.engineConfig);
    if (coalition) {
      events.push({ type: 'coalition', data: coalition });

      // Apply coalition effects
      const coalitionResult = applyCoalitionAttack(coalition, agents, user, this.engineConfig);
      this.state = {
        ...this.state,
        agents: coalitionResult.agents,
        user: coalitionResult.user,
      };
      events.push(...coalitionResult.events);
    }

    // Check auto attack for each agent
    for (const agent of agents) {
      if (canAutoAttack(agent, user, session, now, this.engineConfig)) {
        // Telegraph
        const telegraph = telegraphAutoAttack(agent);
        events.push({ type: 'auto_attack_telegraph', data: telegraph });

        // Trigger attack
        const triggerResult = triggerAutoAttack(agent, session, this.engineConfig);

        // Generate attack message
        const attackMessage = this.generateAutoAttackResponse(agent, triggerResult.impact.type);
        // Fire-and-forget the async generation — store promise for later
        // In practice, this would be awaited; here we set the message synchronously
        // for the event payload. The full async flow is handled by the caller.
        triggerResult.impact.message = `[AUTO ATTACK: ${triggerResult.impact.type}]`;

        events.push({ type: 'auto_attack', data: triggerResult.impact });

        // Update state
        this.state = {
          ...this.state,
          agents: this.state.agents.map(a =>
            a.id === agent.id ? triggerResult.updatedAgent : a,
          ),
          session: triggerResult.updatedSession,
        };

        // Aftermath
        const aftermathResult = autoAttackAftermath(triggerResult.updatedAgent, triggerResult.updatedSession, this.engineConfig);
        events.push({ type: 'auto_attack_aftermath', data: aftermathResult.aftermath });

        this.state = {
          ...this.state,
          agents: this.state.agents.map(a =>
            a.id === agent.id ? aftermathResult.updatedAgent : a,
          ),
          session: aftermathResult.updatedSession,
        };

        break; // Only one auto attack per turn
      }
    }

    // Check last stand
    if (canLastStand(agents, user, session, now, this.engineConfig, this.isPremium)) {
      const opponents = agents.filter(a => a.mode === 'opponent');
      if (opponents.length === 1) {
        const lastOpponent = opponents[0];
        const standType = getLastStandType(lastOpponent);

        // Phase 1: Silence
        const silenceEvent = lastStandPhase1Silence(lastOpponent);
        events.push({ type: 'last_stand', data: silenceEvent });

        // Phase 2: The Stand
        const standEvent = lastStandPhase2TheStand(lastOpponent);
        events.push({ type: 'last_stand', data: standEvent });

        // Phase 3: Eruption
        const eruptionResult = lastStandPhase3Eruption(lastOpponent, session, this.engineConfig);
        events.push({ type: 'last_stand', data: eruptionResult.event });

        this.state = {
          ...this.state,
          agents: this.state.agents.map(a =>
            a.id === lastOpponent.id ? eruptionResult.updatedAgent : a,
          ),
          session: eruptionResult.updatedSession,
        };

        // Phase 4: Dust
        const dustResult = lastStandPhase4Dust(eruptionResult.updatedAgent, eruptionResult.updatedSession, this.engineConfig);
        events.push({ type: 'last_stand', data: dustResult.event });

        this.state = {
          ...this.state,
          agents: this.state.agents.map(a =>
            a.id === lastOpponent.id ? dustResult.updatedAgent : a,
          ),
          session: dustResult.updatedSession,
        };
      }
    }

    return events;
  }

  // ── Private: Extract agent name mentions from text ──

  private extractMentions(text: string): string[] {
    if (!this.state) return [];

    return this.state.agents
      .filter(a => text.toLowerCase().includes(a.name.toLowerCase()))
      .map(a => a.name);
  }
}
