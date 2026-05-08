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
  SessionPhase,
  MessageType,
  MessageStrength,
  Turn,
} from '../types/debate.types';

import type { EngineConfig, TurnResult, EngineEvent, TurnContext, ActionEvent, StreamChunk } from './types';
import { DEFAULT_ENGINE_CONFIG, TensionEventType, AlignmentEventType, generateId } from './types';

import { createInitialState, applyEvent, shouldEndDebate, getState, getActiveAgents, canTransition } from './state';
import { StateAuditTrail } from './state-audit';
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

import { createResilientLLMClient } from './resilient-llm';
import type { ResilientLLMConfig } from './resilient-llm';
import { EngineMetrics } from './engine-metrics';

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
import { LLM_CONFIG } from '../config/llm.config';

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
  private audit = new StateAuditTrail();
  private metrics = new EngineMetrics();

  constructor(config: DebateEngineConfig) {
    this.engineConfig = config.engine ?? DEFAULT_ENGINE_CONFIG;
    const resilientConfig: ResilientLLMConfig = {
      llm: LLM_CONFIG,
      primaryModel: LLM_CONFIG.model,
      fallbackModel1: LLM_CONFIG.fallbackModels[0] ?? 'glm-5.1',
      fallbackModel2: LLM_CONFIG.fallbackModels[1] ?? 'glm-5',
      timeoutMs: 15000,
      retryCount: 1,
      circuitBreakerThreshold: 3,
      circuitBreakerResetMs: 300000,
    };
    this.llm = createResilientLLMClient(resilientConfig);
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
    roles?: Record<string, 'ally' | 'opponent'>,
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

    // Build AgentConfig from PersonaConfig — apply roles if provided
    const agentConfigs: AgentConfig[] = resolvedPersonas.map(p => ({
      name: p.name,
      aggressiveness: p.aggressiveness / 100,
      patience: p.patience / 100,
      influence_power: p.influence_power / 100,
      style: p.style,
      initialRole: roles?.[p.key] ?? roles?.[p.name],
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

    // Determine if user was attacked (for ally defend priority)
    const userWasAttacked = eventType === 'counter' ||
      (result.events?.some(e => e.type === 'tension_update' && e.new > (e.old ?? 0) + 10) ?? false);

    const nextAgent = calculateNextTurn(
      activeAgents,
      this.state.session.activeAgent,
      this.state.mode,
      context,
      this.engineConfig,
      userWasAttacked,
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

    // ── Reaction Chain (non-streaming): agents reply to mentions ──
    const spokeThisTurn = new Set<string>([nextAgent.name]);
    if (concurrentAgents.length > 1) {
      for (const name of concurrentAgents.filter(a => a.id !== nextAgent.id).map(a => a.name)) {
        spokeThisTurn.add(name);
      }
    }

    let chainDepth = 0;
    const chainMessages: Array<{ role: 'agent'; name: string; message: string }> = [];

    if (this.concurrentConfig.reactionChainEnabled) {
      // Collect mentions from primary + concurrent
      const allMentions: string[] = [];
      const primaryMentions = this.extractMentions(agentResponse.message);
      if (primaryMentions.length > 0) allMentions.push(...primaryMentions);
      for (const resp of concurrentResponses) {
        if (resp.mentions) allMentions.push(...resp.mentions);
      }
      const uniqueMentions = [...new Set(allMentions)];
      let pendingTargets = uniqueMentions.filter(m => !spokeThisTurn.has(m));

      while (
        pendingTargets.length > 0 &&
        chainDepth < this.concurrentConfig.maxReactionChainDepth
      ) {
        chainDepth++;
        if (Math.random() >= this.concurrentConfig.reactionProbability) break;

        const targetName = pendingTargets[0];
        const targetAgent = this.state.agents.find(
          a => a.name === targetName || a.name.toLowerCase() === targetName.toLowerCase(),
        );
        if (!targetAgent) { pendingTargets = pendingTargets.slice(1); continue; }

        const chainRoomCtx = buildRoomContext(
          this.state.agents, this.state.user, this.state.session,
          this.state.topic, this.messages, this.socialGraph, this.roomEvents,
        );
        const reactionResp = await this.generateAgentResponseWithAwareness(
          targetAgent, chainRoomCtx,
        );

        chainMessages.push({ role: 'agent', name: targetAgent.name, message: reactionResp.message });
        this.messages.push({ role: 'agent', name: targetAgent.name, message: reactionResp.message });
        this.updateAfterAgentTurn(targetAgent, reactionResp);

        // Track room events
        if (reactionResp.mentions?.length) {
          for (const mentioned of reactionResp.mentions) {
            this.roomEvents.push({
              type: 'agent_mention',
              agents: [targetAgent.name, mentioned],
              turn: this.state.session.turn,
              description: `${targetAgent.name} mentioned ${mentioned}`,
            });
            this.socialGraph = updateSocialGraph(this.socialGraph, {
              type: 'agent_mention',
              agents: [targetAgent.name, mentioned],
              turn: this.state.session.turn,
              description: `${targetAgent.name} mentioned ${mentioned}`,
            });
          }
        }
        if (reactionResp.intent === 'attack' && reactionResp.mentions?.length) {
          this.roomEvents.push({
            type: 'clash_between_agents',
            agents: [targetAgent.name, reactionResp.mentions[0]],
            turn: this.state.session.turn,
            description: `${targetAgent.name} clashed with ${reactionResp.mentions[0]}`,
          });
        }

        spokeThisTurn.add(targetAgent.name);
        const newMentions = (reactionResp.mentions ?? []).filter(
          m => !spokeThisTurn.has(m) && !pendingTargets.includes(m),
        );
        pendingTargets = [...pendingTargets.slice(1), ...newMentions];
      }
    }

    // 10. Update state after agent turn
    this.updateAfterAgentTurn(nextAgent, agentResponse);

    // 11. Check for special events
    const specialEvents = this.checkSpecialEvents();

    // 12. Check for special event types (BEFORE end conditions)
    // Coalition should NOT auto-end the debate — it's a recoverable event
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

    // 13. Check end conditions (AFTER special events — coalition already handled above)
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

    // Build room context for social awareness (mentions, inter-agent dynamics)
    const roomCtx = buildRoomContext(
      this.state.agents, this.state.user, this.state.session,
      this.state.topic, this.messages, this.socialGraph, this.roomEvents,
    );

    const promptContext: PromptContext = {
      session: this.state.session,
      user: this.state.user,
      agents: this.state.agents,
      topic: this.state.topic,
      mode: this.state.mode,
      lastMessages: this.messages,
      respondingTo: this.getRespondingTo(nextAgent),
      isPremium: this.isPremium,
      language: this.language,
      roomContext: roomCtx,
    };

    const systemPrompt = buildSystemPrompt(persona, promptContext, this.engineConfig);
    const turnPrompt = buildTurnPrompt(persona, promptContext);
    const conversationMessages = this.buildConversationMessages();

    let fullMessage = '';
    const stream = this.llm.generateStreamRaw(turnPrompt, systemPrompt, conversationMessages);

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

    // Emit agent_done for primary agent
    const primaryAgentState = this.state.agents.find(a => a.id === nextAgent.id) ?? nextAgent;
    yield {
      type: 'agent_done',
      agentName: nextAgent.name,
      message: parsed.message,
      agent: primaryAgentState,
    };

    // ── Concurrent agents (room awareness) ──
    const roomAwarenessEvents: RoomAwarenessEvent[] = [];
    const concurrentAgents = selectConcurrentAgents(
      nextAgent, this.state.agents, roomCtx,
      this.concurrentConfig, this.selfDiscussionTurns,
    );

    // Track which agents spoke this turn (for reaction chain dedup)
    const spokeThisTurn = new Set<string>([nextAgent.name]);
    let secondaryAgents: AgentState[] = [];
    let concurrentResponses: AgentMessageWithAwareness[] = [];

    if (concurrentAgents.length > 1) {
      secondaryAgents = concurrentAgents.filter(a => a.id !== nextAgent.id);
      for (const name of secondaryAgents.map(a => a.name)) {
        spokeThisTurn.add(name);
      }

      // Generate responses for secondary agents in parallel
      const promises = secondaryAgents.map(a => this.generateAgentResponseWithAwareness(a, roomCtx));
      concurrentResponses = await Promise.all(promises);

      // Resolve collisions between all responses
      const primaryAwareness: AgentMessageWithAwareness = {
        message: parsed.message,
        emotion: (parsed as any).emotion ?? 'neutral',
        targets: (parsed as any).targets ?? [],
        argumentStrength: (parsed as any).argumentStrength ?? 'medium',
        raw: fullMessage,
        mentions: parsed.mentions ?? [],
        replyTo: (parsed as any).replyTo,
        intent: (parsed as any).intent ?? 'neutral',
      };
      const allResponses = [primaryAwareness, ...concurrentResponses];
      const { responses: resolved, clashes } = resolveCollisions(allResponses, this.concurrentConfig);

      // Track self-discussion
      this.selfDiscussionTurns++;

      // Stream each concurrent agent's response with staggered delivery
      for (let i = 0; i < concurrentResponses.length; i++) {
        const resp = concurrentResponses[i];
        const respAgent = secondaryAgents[i];

        // Small stagger delay between agents
        if (i > 0) {
          const staggerMs = 300 + Math.random() * 1200;
          await new Promise(r => setTimeout(r, staggerMs));
        }

        // Emit meta for concurrent agent
        const updatedAgent = this.state.agents.find(a => a.id === respAgent.id) ?? respAgent;
        yield {
          type: 'meta',
          agent: updatedAgent,
        };

        // Simulate streaming the concurrent agent's message
        const msgText = resp.message;
        const chunkSize = 4;
        for (let j = 0; j < msgText.length; j += chunkSize) {
          yield {
            type: 'text' as const,
            chunk: msgText.slice(j, j + chunkSize),
            agentName: respAgent.name,
          };
        }

        // Record concurrent agent message
        this.messages.push({
          role: 'agent',
          name: respAgent.name,
          message: resp.message,
        });

        // Update state for concurrent agent
        this.updateAfterAgentTurn(respAgent, resp);

        // Emit agent_done for concurrent agent
        yield {
          type: 'agent_done',
          agentName: respAgent.name,
          message: resp.message,
          agent: this.state.agents.find(a => a.id === respAgent.id) ?? respAgent,
        };

        // Build room awareness events for mentions
        if (resp.mentions && resp.mentions.length > 0) {
          for (const mentioned of resp.mentions) {
            roomAwarenessEvents.push({
              type: 'agent_mention',
              data: {
                source: respAgent.name,
                target: mentioned,
                message: resp.message,
                turn: this.state.session.turn,
              },
            });
          }
        }
      }

      // Build clash events
      for (const clash of clashes) {
        roomAwarenessEvents.push({
          type: 'clash_agents',
          data: {
            agent1: clash.agent1,
            agent2: clash.agent2,
            topic: clash.topic,
            turn: this.state.session.turn,
          },
        });

        this.roomEvents.push({
          type: 'clash_between_agents',
          agents: [clash.agent1, clash.agent2],
          turn: this.state.session.turn,
          description: `${clash.agent1} and ${clash.agent2} clashed on ${clash.topic}`,
        });
      }

      // Check for ally forming signals
      for (const resp of concurrentResponses) {
        if ((resp as any).intent === 'support' && resp.mentions && resp.mentions.length > 0) {
          roomAwarenessEvents.push({
            type: 'ally_forming',
            data: {
              agents: [resp.mentions[0]],
              reason: 'Mutual support detected',
              turn: this.state.session.turn,
            },
          });
        }
      }
    }

    // ── Reaction Chain: agents reply to mentions without waiting for user ──
    if (this.concurrentConfig.reactionChainEnabled) {
      // Collect all mentions from this turn (primary + concurrent)
      const allMentions: string[] = [];
      if (parsed.mentions) allMentions.push(...parsed.mentions);
      for (const resp of concurrentResponses) {
        if (resp.mentions) allMentions.push(...resp.mentions);
      }
      // Deduplicate
      const uniqueMentions = [...new Set(allMentions)];

      // Track pending mentions for chain (exclude agents that already spoke)
      let pendingTargets = uniqueMentions.filter(m => !spokeThisTurn.has(m));

      let chainDepth = 0;
      let totalChainExchanges = 0;

      while (
        pendingTargets.length > 0 &&
        chainDepth < this.concurrentConfig.maxReactionChainDepth
      ) {
        chainDepth++;

        // Pick up to 1 agent to reply (keep it focused, not chaos)
        // Probability check — not every mention triggers a reply
        const shouldReact = Math.random() < this.concurrentConfig.reactionProbability;
        if (!shouldReact) break;

        // Find the target agent
        const targetName = pendingTargets[0];
        const targetAgent = this.state.agents.find(
          a => a.name === targetName || a.name.toLowerCase() === targetName.toLowerCase(),
        );

        if (!targetAgent) {
          pendingTargets = pendingTargets.slice(1);
          continue;
        }

        // Rebuild room context with latest state
        const chainRoomCtx = buildRoomContext(
          this.state.agents, this.state.user, this.state.session,
          this.state.topic, this.messages, this.socialGraph, this.roomEvents,
        );

        // Notify client: reaction chain starting
        yield {
          type: 'reaction_chain_start',
          depth: chainDepth,
          mentions: pendingTargets,
        };

        // Cooldown delay
        const cooldownMs = this.concurrentConfig.reactionCooldownMs + Math.random() * 1000;
        await new Promise(r => setTimeout(r, cooldownMs));

        // Generate the reaction response
        const reactionResp = await this.generateAgentResponseWithAwareness(
          targetAgent, chainRoomCtx,
        );

        // Stream the reaction
        yield {
          type: 'meta',
          agent: this.state.agents.find(a => a.id === targetAgent.id) ?? targetAgent,
        };

        const reactMsgText = reactionResp.message;
        const chunkSize = 4;
        for (let j = 0; j < reactMsgText.length; j += chunkSize) {
          yield {
            type: 'text' as const,
            chunk: reactMsgText.slice(j, j + chunkSize),
            agentName: targetAgent.name,
          };
        }

        // Record message
        this.messages.push({
          role: 'agent',
          name: targetAgent.name,
          message: reactionResp.message,
        });

        // Update state
        this.updateAfterAgentTurn(targetAgent, reactionResp);

        // Emit done
        yield {
          type: 'agent_done',
          agentName: targetAgent.name,
          message: reactionResp.message,
          agent: this.state.agents.find(a => a.id === targetAgent.id) ?? targetAgent,
        };

        // Track room awareness events
        if (reactionResp.mentions && reactionResp.mentions.length > 0) {
          for (const mentioned of reactionResp.mentions) {
            roomAwarenessEvents.push({
              type: 'agent_mention',
              data: {
                source: targetAgent.name,
                target: mentioned,
                message: reactionResp.message,
                turn: this.state.session.turn,
              },
            });
          }

          this.roomEvents.push({
            type: 'agent_mention',
            agents: [targetAgent.name, reactionResp.mentions[0]],
            turn: this.state.session.turn,
            description: `${targetAgent.name} mentioned ${reactionResp.mentions[0]}`,
          });
          this.socialGraph = updateSocialGraph(this.socialGraph, {
            type: 'agent_mention',
            agents: [targetAgent.name, reactionResp.mentions[0]],
            turn: this.state.session.turn,
            description: `${targetAgent.name} mentioned ${reactionResp.mentions[0]}`,
          });
        }

        // Track clash if intent is attack
        if (reactionResp.intent === 'attack' && reactionResp.mentions && reactionResp.mentions.length > 0) {
          roomAwarenessEvents.push({
            type: 'clash_agents',
            data: {
              agent1: targetAgent.name,
              agent2: reactionResp.mentions[0],
              topic: reactionResp.targets[0] ?? 'unknown',
              turn: this.state.session.turn,
            },
          });
        }

        spokeThisTurn.add(targetAgent.name);
        totalChainExchanges++;

        // Set up next iteration: check if reaction mentions someone new
        const newMentions = (reactionResp.mentions ?? []).filter(
          m => !spokeThisTurn.has(m) && !pendingTargets.includes(m),
        );
        pendingTargets = [
          ...pendingTargets.slice(1),  // remove current target
          ...newMentions,              // add newly mentioned agents
        ];
      }

      if (totalChainExchanges > 0) {
        yield {
          type: 'reaction_chain_end',
          depth: chainDepth,
          totalExchanges: totalChainExchanges,
        };
      }
    }

    // Also build room events from primary agent's mentions/replyTo
    if (parsed.mentions && parsed.mentions.length > 0) {
      for (const mentioned of parsed.mentions) {
        roomAwarenessEvents.push({
          type: 'agent_mention',
          data: {
            source: nextAgent.name,
            target: mentioned,
            message: parsed.message,
            turn: this.state.session.turn,
          },
        });

        this.roomEvents.push({
          type: 'agent_mention',
          agents: [nextAgent.name, mentioned],
          turn: this.state.session.turn,
          description: `${nextAgent.name} mentioned ${mentioned}`,
        });
        this.socialGraph = updateSocialGraph(this.socialGraph, {
          type: 'agent_mention',
          agents: [nextAgent.name, mentioned],
          turn: this.state.session.turn,
          description: `${nextAgent.name} mentioned ${mentioned}`,
        });
      }
    }

    // Check special events + end conditions
    // Special events FIRST — coalition should NOT auto-end debate
    const specialEvents = this.checkSpecialEvents();

    let resultType: TurnResult['type'] = 'normal';
    if (specialEvents.some(e => e.type === 'coalition')) resultType = 'coalition';
    else if (specialEvents.some(e => e.type === 'auto_attack' || e.type === 'auto_attack_telegraph')) resultType = 'auto_attack';
    else if (specialEvents.some(e => e.type === 'last_stand')) resultType = 'last_stand';
    else {
      const endCheck = shouldEndDebate(this.state, this.engineConfig);
      if (endCheck.ended) resultType = 'ended';
    }

    yield {
      type: 'done',
      result: {
        type: resultType,
        agent: primaryAgentState,
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: [...(stateResult.events ?? []), ...specialEvents],
        message: parsed.message,
        roomAwarenessEvents,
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

  getMetrics() {
    return this.metrics.getSnapshot();
  }

  // ── Private: Generate Agent Response via LLM ──

  // ── Private: Generate Agent Response via LLM (with retry on parse failure) ──

  /**
   * Generate LLM response with retry on parse failure.
   * If parseLLMResponse returns empty/invalid, retries with stricter prompt.
   * Code-layer retry — no LLM decision involved.
   */
  private async generateWithRetry(
    turnPrompt: string,
    systemPrompt: string,
    conversationMessages: Array<{ role: 'user' | 'assistant'; content: string }> | undefined,
    maxAttempts: number = 3,
  ): Promise<{ parsed: LLMResponse; raw: string }> {
    let currentPrompt = turnPrompt;
    let lastParsed = parseLLMResponse('');
    let lastRaw = '';

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const startMs = Date.now();
      const raw = await this.llm.generate(currentPrompt, systemPrompt, conversationMessages);
      const latencyMs = Date.now() - startMs;
      const parsed = parseLLMResponse(raw);
      lastParsed = parsed;
      lastRaw = raw;

      // Record LLM call metrics
      const isValid = parsed.message && parsed.message.trim().length > 5;
      this.metrics.recordLLMCall(1, latencyMs, true);

      // Valid response: has actual message content (not just defaults)
      if (isValid) {
        if (attempt > 0) {
          console.warn(`[ControlFlow] LLM retry succeeded on attempt ${attempt + 1}`);
          this.metrics.recordLLMRetry();
        }
        this.metrics.recordResponseValidation(true, attempt + 1, 0);
        return { parsed, raw };
      }

      // Record retry for invalid response
      if (attempt < maxAttempts - 1) {
        this.metrics.recordLLMRetry();
        console.warn(`[ControlFlow] LLM response invalid (attempt ${attempt + 1}/${maxAttempts}), retrying...`);
        currentPrompt = turnPrompt + '\n\n[CRITICAL: You MUST respond with valid JSON only. No text before or after the JSON object. Format: {"message":"...","emotion":"...","targets":[],"argumentStrength":"medium","mentions":[],"intent":"neutral"}]';
      }
    }

    // All retries exhausted — return last attempt (degraded)
    console.warn(`[ControlFlow] All ${maxAttempts} LLM attempts failed, using degraded response`);
    this.metrics.recordResponseValidation(false, maxAttempts, 0);
    return { parsed: lastParsed, raw: lastRaw };
  }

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
      respondingTo: this.getRespondingTo(agent),
      isPremium: this.isPremium,
      language: this.language,
    };

    const systemPrompt = buildSystemPrompt(persona, context, this.engineConfig);
    const turnPrompt = buildTurnPrompt(persona, context);
    const conversationMessages = this.buildConversationMessages();

    const { parsed, raw } = await this.generateWithRetry(turnPrompt, systemPrompt, conversationMessages);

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
      respondingTo: this.getRespondingTo(agent),
      isPremium: this.isPremium,
      language: this.language,
      roomContext: roomCtx,
    };

    const systemPrompt = buildSystemPrompt(persona, context, this.engineConfig);
    const turnPrompt = buildTurnPrompt(persona, context);
    const conversationMessages = this.buildConversationMessages();

    const { parsed, raw } = await this.generateWithRetry(turnPrompt, systemPrompt, conversationMessages);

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
    const conversationMessages = this.buildConversationMessages();

    const { parsed } = await this.generateWithRetry(attackPrompt, systemPrompt, conversationMessages);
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
    const conversationMessages = this.buildConversationMessages();

    const { parsed } = await this.generateWithRetry(standPrompt, systemPrompt, conversationMessages);
    return parsed.message;
  }

  // ── Private: Build multi-turn conversation messages for LLM API ──

  private buildConversationMessages(maxMessages = 16): Array<{ role: 'user' | 'assistant'; content: string }> {
    const recent = this.messages.slice(-maxMessages);
    if (recent.length === 0) return [];

    const result: Array<{ role: 'user' | 'assistant'; content: string }> = [];

    for (const msg of recent) {
      if (msg.role === 'user') {
        result.push({ role: 'user', content: msg.message });
      } else {
        // Agent messages — prefix with agent name for clarity
        const speaker = msg.name ?? 'Agent';
        result.push({ role: 'assistant', content: `[${speaker}]: ${msg.message}` });
      }
    }

    // Remove the last message if it's from an assistant — it would be redundant
    // since the turnPrompt already contains "you are responding to..." context
    // Actually, keep all — the LLM needs full context including what was just said
    return result;
  }

  // ── Private: Get responding-to target for dynamic prompts ──

  private getRespondingTo(currentAgent: AgentState): string | undefined {
    if (this.messages.length === 0) return undefined;
    const lastMsg = this.messages[this.messages.length - 1];
    if (lastMsg.role === 'agent' && lastMsg.name && lastMsg.name !== currentAgent.name) {
      return lastMsg.name;
    }
    return undefined; // last was user or same agent → default to user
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
    };

    // Set phase to user_turn via transition enforcement
    this.state = {
      ...this.state,
      session: {
        ...this.state.session,
        activeAgent: agent.id,
      },
    };
    this.setPhase('user_turn', 'agent response complete', agent.id);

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

  // ── Private: Phase Management ──

  private setPhase(newPhase: SessionPhase, reason: string = 'unspecified', agentId?: string): void {
    if (!this.state) return;
    const currentPhase = this.state.session.phase;
    if (currentPhase === newPhase) return; // No-op for same phase

    if (!canTransition(currentPhase, newPhase)) {
      console.warn(`[Engine] Invalid phase transition blocked: ${currentPhase} → ${newPhase} (reason: ${reason})`);
      this.metrics.recordStateTransition(false);
      return;
    }

    this.metrics.recordStateTransition(true);

    this.audit.record(currentPhase, newPhase, reason, agentId, {
      tension: this.state.agents.map(a => ({ name: a.name, tension: a.tension, alignment: a.alignment })),
    });

    this.state = {
      ...this.state,
      session: {
        ...this.state.session,
        phase: newPhase,
      },
    };
    console.debug(`[Engine] Phase: ${currentPhase} → ${newPhase} (${reason})`);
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
