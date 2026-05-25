/**
 * BY ONE AYO — Brainstorm Engine
 * Orchestrator for brainstorm mode (collaborative multi-agent ideation).
 * Simpler than DebateEngine: no tension, no alignment, no attacks.
 */

import type {
  BrainstormAgent,
  BrainstormAgentRole,
  BrainstormPhase,
  BrainstormSession,
  BrainstormTurn,
  BrainstormOutput,
  BrainstormOutputSection,
  BrainstormRevision,
  StartBrainstormDto,
  BrainstormTechnique,
} from '../types/brainstorm.types';
import { BRAINSTORM_PERSONA_ROLE_MAP } from '../types/brainstorm.types';
import { sanitizeOutput } from '../common/utils/input-sanitizer';

import type { LLMConfig, LLMClient } from './llm-client';
import { createLLMClient } from './llm-client';
import { LLM_CONFIG } from '../config/llm.config';

// ── Output Sanitization Helper ──

/** Sanitize all string fields in a BrainstormOutput from LLM leakage. */
function sanitizeBrainstormOutput(output: Record<string, string[] | string>): BrainstormOutput {
  const sanitize = (v: string): string => sanitizeOutput(v);
  const sanitizeArr = (arr: string[]): string[] => arr.map(sanitize);
  const raw = (key: string): string => sanitize(String(output[key] ?? ''));

  return {
    summary: raw('summary'),
    strengths: sanitizeArr((output.strengths as string[]) ?? []),
    weaknesses: sanitizeArr((output.weaknesses as string[]) ?? []),
    opportunities: sanitizeArr((output.opportunities as string[]) ?? []),
    risks: sanitizeArr((output.risks as string[]) ?? []),
    suggestions: sanitizeArr((output.suggestions as string[]) ?? []),
    unansweredQuestions: sanitizeArr((output.unansweredQuestions as string[]) ?? []),
    nextSteps: sanitizeArr((output.nextSteps as string[]) ?? []),
  };
}

/** Sanitize a string array from LLM (used in revision). */
function sanitizeStringArray(arr: string[]): string[] {
  return arr.map(s => sanitizeOutput(s));
}

import type { PersonaConfig } from '../data/personas';
import { PERSONAS } from '../data/personas';

import {
  buildBrainstormSystemPrompt,
  buildBrainstormTurnPrompt,
  buildSynthesisPrompt,
  buildRevisionPrompt,
  parseBrainstormLLMResponse,
  parseSynthesisResponse,
  parseRevisionResponse,
  buildEnhancedSynthesisPrompt,
} from './brainstorm-prompts';
import type { BrainstormPromptContext } from './brainstorm-prompts';

// ── Types ──

export interface BrainstormEngineResult {
  turn: BrainstormTurn;
  phase: BrainstormPhase;
  turnCount: number;
  maxTurns: number;
  autoContinueCount: number;
  shouldSynthesize: boolean;
}

export interface BrainstormStreamEvent {
  type: 'agent_speaking' | 'agent_chunk' | 'agent_done' | 'phase_change' | 'technique_change' | 'synthesis_done' | 'revision_done' | 'brainstorm_ended';
  agentName?: string;
  agentRole?: BrainstormAgentRole;
  chunk?: string;
  message?: string;
  mentions?: string[];
  replyTo?: string;
  oldPhase?: BrainstormPhase;
  newPhase?: BrainstormPhase;
  output?: BrainstormOutput;
  data?: { output?: BrainstormOutput | null; revisions?: BrainstormRevision[] };
  revision?: BrainstormRevision;
  // BMAD fields
  oldTechnique?: string | null;
  newTechnique?: string | null;
  ideaCount?: number;
  currentTechnique?: BrainstormTechnique;
}

// ── Config ──

export const BRAINSTORM_ENGINE_DEFAULTS = {
  maxTurns: 20,
  maxTurnsBmad: 40,
  maxAutoContinue: 3,
  maxConcurrentAgents: 2,
  staggerDelayMs: [100, 400] as [number, number],
  contextWindowSize: 10,
  minTurnsBeforeSynthesis: 6,
  ideasPerTechnique: 8,       // BMAD: switch technique every N ideas
  coachingCycleLength: 4,     // BMAD: 4-step coaching cycle
};

export class BrainstormEngine {
  private llm: LLMClient;
  private session: BrainstormSession | null = null;
  private personaMap: Map<string, PersonaConfig> = new Map();
  private config = BRAINSTORM_ENGINE_DEFAULTS;

  constructor(llmConfig?: LLMConfig) {
    this.llm = createLLMClient(llmConfig ?? LLM_CONFIG);
  }

  // ── Initialize ──

  init(dto: StartBrainstormDto, sessionId: string, techniques: BrainstormTechnique[] = []): BrainstormSession {
    const { idea, agents: personaKeys, focus, language = 'id', customRoles, approach } = dto;

    // Resolve personas (default to architect/skeptic/visionary if not specified)
    const keys = personaKeys?.length ? personaKeys : ['the-architect', 'the-skeptic', 'the-visionary'];
    const resolvedPersonas = keys.map(key => {
      const persona = PERSONAS.find(p => p.key === key || p.name.toLowerCase() === key.toLowerCase());
      if (!persona) throw new Error(`Persona not found: ${key}`);
      return persona;
    });

    // Build persona map
    this.personaMap.clear();
    for (const p of resolvedPersonas) {
      this.personaMap.set(p.name, p);
    }

    // Build agents with brainstorm roles
    const bsAgents: BrainstormAgent[] = resolvedPersonas.map(p => {
      const role = customRoles?.[p.key]
        ?? customRoles?.[p.name.toLowerCase()]
        ?? BRAINSTORM_PERSONA_ROLE_MAP[p.key]
        ?? BRAINSTORM_PERSONA_ROLE_MAP[p.name.toLowerCase()]
        ?? 'builder';
      return {
        id: p.key,
        name: p.name,
        role: role as BrainstormAgentRole,
        config: {
          aggressiveness: p.aggressiveness,
          patience: p.patience,
          influence_power: p.influence_power,
          style: p.style,
        },
      };
    });

    // Ensure at least one facilitator
    if (!bsAgents.some(a => a.role === 'facilitator')) {
      bsAgents[0].role = 'facilitator';
    }

    this.session = {
      id: sessionId,
      idea,
      focus,
      language,
      phase: 'idle',
      agents: bsAgents,
      turns: [],
      output: null,
      revisions: [],
      currentTurn: 0,
      maxTurns: (techniques.length > 0 || !!approach) ? this.config.maxTurnsBmad : this.config.maxTurns,
      autoContinueCount: 0,
      maxAutoContinue: this.config.maxAutoContinue,
      createdAt: new Date(),
      // BMAD fields
      approach: approach ?? (techniques.length > 0 ? 'user-selected' : undefined),
      selectedTechniques: techniques,
      currentTechniqueIndex: 0,
      ideaCount: 0,
      ideaDomains: [],
      coachingCycle: 0,
      isBmadMode: techniques.length > 0 || !!approach,
    };

    return { ...this.session };
  }

  // ── Start (move to opening phase) ──

  start(): BrainstormPhase {
    this.requireSession();
    // BMAD mode: start at 'setup' phase (technique selection done), then go to exploration
    if (this.session!.isBmadMode) {
      this.session!.phase = 'exploration';
    } else {
      this.session!.phase = 'opening';
    }
    this.session!.currentTurn = 0;
    return this.session!.phase;
  }

  // ── Select Next Agent (weighted, reply-chain aware) ──

  selectNextAgent(): BrainstormAgent {
    this.requireSession();

    const agents = this.session!.agents;
    const turn = this.session!.currentTurn;
    const phase = this.session!.phase;

    // Opening: facilitator goes first
    if (phase === 'opening' && turn === 0) {
      const facilitator = agents.find(a => a.role === 'facilitator');
      if (facilitator) return facilitator;
    }

    // Analyze last agent turn for reply chain signals
    const lastAgentTurn = [...this.session!.turns]
      .reverse()
      .find(t => t.role === 'agent');
    const lastMentions = lastAgentTurn?.mentions ?? [];
    const lastReplyTo = lastAgentTurn?.replyTo;

    // Track how recently each agent spoke (index from end)
    const lastSpokenIndex = new Map<string, number>();
    const agentTurns = this.session!.turns.filter(t => t.role === 'agent');
    for (let i = agentTurns.length - 1; i >= 0; i--) {
      const name = agentTurns[i].agentName;
      if (name && !lastSpokenIndex.has(name)) {
        lastSpokenIndex.set(name, agentTurns.length - 1 - i);
      }
    }

    // Find agents that were mentioned/replied-to but haven't responded yet
    const pendingRespondents = new Set<string>();
    if (lastMentions.length > 0 || lastReplyTo) {
      const targets = lastReplyTo ? [lastReplyTo, ...lastMentions] : lastMentions;
      for (const target of targets) {
        const normalized = target.toLowerCase().replace(/[^a-z0-9]/g, '');
        // Check if this mentioned agent has spoken AFTER the last turn
        const lastTurnIdx = agentTurns.findIndex(t => t === lastAgentTurn);
        const respondedAfter = agentTurns
          .slice(lastTurnIdx + 1)
          .some(t => t.agentName?.toLowerCase().replace(/[^a-z0-9]/g, '') === normalized);
        if (!respondedAfter) {
          pendingRespondents.add(target);
        }
      }
    }

    // Build weights
    const weights = agents.map(agent => {
      let weight = 1;

      // Facilitator gets boost in opening and late turns
      if (agent.role === 'facilitator') {
        if (phase === 'opening') weight += 2;
        if (turn >= this.session!.maxTurns - 4) weight += 2;
      }

      // BOOST: Agent was mentioned/replied-to but hasn't responded (reply chain)
      const agentNameNormalized = agent.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const pending of Array.from(pendingRespondents)) {
        if (pending.toLowerCase().replace(/[^a-z0-9]/g, '') === agentNameNormalized) {
          weight += 5; // Strong priority to respond
        }
      }

      // BOOST: Agent hasn't spoken recently — ensure participation
      const spokeAgo = lastSpokenIndex.get(agent.name) ?? 999;
      if (spokeAgo >= 3) weight += 2; // Hasn't spoken in 3+ turns
      else if (spokeAgo >= 2) weight += 1;

      // PENALTY: Same agent speaking consecutively
      if (lastAgentTurn?.agentName === agent.name) {
        weight *= 0.1;
      }

      // Slight randomization (lower impact than before)
      weight += Math.random() * 0.3;

      return { agent, weight };
    });

    // Weighted random selection
    const totalWeight = weights.reduce((sum, w) => sum + w.weight, 0);
    let random = Math.random() * totalWeight;
    for (const { agent, weight } of weights) {
      random -= weight;
      if (random <= 0) return agent;
    }

    return agents[0];
  }

  // ── Generate Agent Response (non-streaming) ──

  async generateResponse(agent: BrainstormAgent): Promise<BrainstormEngineResult> {
    this.requireSession();

    const ctx = this.buildPromptContext(agent);

    const systemPrompt = buildBrainstormSystemPrompt(
      this.personaMap.get(agent.name)!,
      ctx,
    );
    const turnPrompt = buildBrainstormTurnPrompt(ctx);

    const raw = await this.llm.generate(turnPrompt, systemPrompt, this.buildConversationMessages());
    const parsed = parseBrainstormLLMResponse(raw);

    const turn: BrainstormTurn = {
      id: this.generateId(),
      role: 'agent',
      agentName: agent.name,
      agentRole: agent.role,
      content: parsed.message,
      mentions: parsed.mentions,
      replyTo: parsed.replyTo,
      createdAt: new Date(),
    };

    this.session!.turns.push(turn);
    this.session!.currentTurn++;

    // BMAD: track ideas and domains
    if (this.session!.isBmadMode && parsed.intent !== 'question') {
      this.session!.ideaCount++;
      // Auto-assign a domain tag (heuristic based on intent/content)
      const domain = this.inferDomain(parsed.message);
      this.session!.ideaDomains.push(domain);
      this.session!.coachingCycle++;
    }

    // Update phase
    let shouldSynthesize = false;
    if (this.session!.isBmadMode) {
      shouldSynthesize = this.updateBmadPhase();
    } else {
      // Legacy phase transitions
      if (this.session!.phase === 'opening' && this.session!.currentTurn >= 2) {
        this.session!.phase = 'discussion';
      }
      if (
        this.session!.phase === 'discussion' &&
        this.session!.currentTurn >= this.config.minTurnsBeforeSynthesis &&
        this.session!.currentTurn >= this.session!.maxTurns
      ) {
        shouldSynthesize = true;
      }
    }

    return {
      turn,
      phase: this.session!.phase,
      turnCount: this.session!.currentTurn,
      maxTurns: this.session!.maxTurns,
      autoContinueCount: this.session!.autoContinueCount,
      shouldSynthesize,
    };
  }

  // ── Generate Agent Response (streaming) ──

  async *generateResponseStream(agent: BrainstormAgent): AsyncGenerator<BrainstormStreamEvent> {
    this.requireSession();

    const ctx = this.buildPromptContext(agent);

    const systemPrompt = buildBrainstormSystemPrompt(
      this.personaMap.get(agent.name)!,
      ctx,
    );
    const turnPrompt = buildBrainstormTurnPrompt(ctx);

    yield { type: 'agent_speaking', agentName: agent.name, agentRole: agent.role };

    let fullMessage = '';
    for await (const chunk of this.llm.generateStream(turnPrompt, systemPrompt, this.buildConversationMessages())) {
      fullMessage += chunk;
      yield { type: 'agent_chunk', agentName: agent.name, chunk };
    }

    const parsed = parseBrainstormLLMResponse(fullMessage);

    const turn: BrainstormTurn = {
      id: this.generateId(),
      role: 'agent',
      agentName: agent.name,
      agentRole: agent.role,
      content: parsed.message,
      mentions: parsed.mentions,
      replyTo: parsed.replyTo,
      createdAt: new Date(),
    };

    this.session!.turns.push(turn);
    this.session!.currentTurn++;

    // BMAD: track ideas and domains
    if (this.session!.isBmadMode && parsed.intent !== 'question') {
      this.session!.ideaCount++;
      const domain = this.inferDomain(parsed.message);
      this.session!.ideaDomains.push(domain);
      this.session!.coachingCycle++;
    }

    // Update phase
    let shouldSynthesize = false;
    const oldPhase = this.session!.phase;

    if (this.session!.isBmadMode) {
      shouldSynthesize = this.updateBmadPhase();
      if (this.session!.phase !== oldPhase) {
        yield { type: 'phase_change', oldPhase, newPhase: this.session!.phase };
      }
    } else {
      // Legacy phase transitions
      if (oldPhase === 'opening' && this.session!.currentTurn >= 2) {
        this.session!.phase = 'discussion';
        yield { type: 'phase_change', oldPhase, newPhase: 'discussion' };
      }

      if (
        this.session!.phase === 'discussion' &&
        this.session!.currentTurn >= this.config.minTurnsBeforeSynthesis &&
        this.session!.currentTurn >= this.session!.maxTurns
      ) {
        shouldSynthesize = true;
      }
    }

    yield {
      type: 'agent_done',
      agentName: agent.name,
      agentRole: agent.role,
      message: parsed.message,
      mentions: parsed.mentions,
      replyTo: parsed.replyTo,
    };
  }

  // ── Generate Multiple Responses (auto-continue or batch) ──

  async *generateMultiResponse(count: number = 2): AsyncGenerator<BrainstormStreamEvent> {
    this.requireSession();

    const selectedAgents: BrainstormAgent[] = [];
    const usedNames = new Set<string>();
    for (let i = 0; i < Math.min(count, this.config.maxConcurrentAgents); i++) {
      const agent = this.selectNextAgent();
      if (usedNames.has(agent.name)) {
        // Pick a different agent
        const alt = this.session!.agents.find(a => !usedNames.has(a.name));
        selectedAgents.push(alt ?? agent);
        usedNames.add(alt?.name ?? agent.name);
      } else {
        selectedAgents.push(agent);
        usedNames.add(agent.name);
      }
    }

    if (selectedAgents.length <= 1) {
      // Single agent — no parallelism needed
      for (const agent of selectedAgents) {
        if (this.session!.currentTurn >= this.session!.maxTurns) break;
        const generator = this.generateResponseStream(agent);
        for await (const event of generator) {
          yield event;
        }
      }
    } else {
      // Multiple agents — run in parallel, buffer then yield interleaved
      const agentEvents: Map<string, BrainstormStreamEvent[]> = new Map();
      const agentDone: Map<string, boolean> = new Map();

      for (const agent of selectedAgents) {
        agentEvents.set(agent.name, []);
        agentDone.set(agent.name, false);
      }

      // Start all generators in parallel
      const generators = selectedAgents.map(agent => ({
        agent,
        gen: this.generateResponseStream(agent),
      }));

      // Collect events from all generators concurrently
      const collectPromises = generators.map(async ({ agent, gen }) => {
        for await (const event of gen) {
          agentEvents.get(agent.name)!.push(event);
        }
        agentDone.set(agent.name, true);
      });

      const collectAll = Promise.all(collectPromises);

      // Yield events as they arrive (poll-based interleaving)
      while (!Array.from(agentDone.values()).every(Boolean)) {
        let yielded = false;
        for (const agent of selectedAgents) {
          const events = agentEvents.get(agent.name)!;
          if (events.length > 0) {
            yield events.shift()!;
            yielded = true;
          }
        }
        if (!yielded) {
          await new Promise(r => setTimeout(r, 20)); // small poll interval
        }
      }

      // Drain remaining buffered events
      for (const agent of selectedAgents) {
        const events = agentEvents.get(agent.name)!;
        for (const event of events) {
          yield event;
        }
      }

      await collectAll; // ensure all promises settled
    }

    // Increment auto-continue counter
    this.session!.autoContinueCount++;
  }

  // ── Process User Reply ──

  async *processUserReply(text: string): AsyncGenerator<BrainstormStreamEvent> {
    this.requireSession();

    // Record user turn
    const userTurn: BrainstormTurn = {
      id: this.generateId(),
      role: 'user',
      content: text,
      createdAt: new Date(),
    };
    this.session!.turns.push(userTurn);

    // Reset auto-continue on user input
    this.session!.autoContinueCount = 0;

    // Generate 1-2 agent responses
    const responseCount = this.session!.agents.length >= 4 ? 2 : 1;
    yield* this.generateMultiResponse(responseCount);
  }

  // ── Synthesize ──

  async *synthesize(): AsyncGenerator<BrainstormStreamEvent> {
    this.requireSession();

    const oldPhase = this.session!.phase;
    this.session!.phase = 'synthesizing';
    yield { type: 'phase_change', oldPhase, newPhase: 'synthesizing' };

    let prompt: string;
    let systemPrompt: string;

    if (this.session!.isBmadMode) {
      // BMAD: use enhanced synthesis prompt
      const techniquesUsed = this.session!.selectedTechniques.map(t => t.name);
      const domainDistribution: Record<string, number> = {};
      for (const d of this.session!.ideaDomains) {
        domainDistribution[d] = (domainDistribution[d] ?? 0) + 1;
      }
      prompt = buildEnhancedSynthesisPrompt(
        this.session!.idea,
        this.session!.focus,
        this.session!.turns,
        this.session!.language,
        techniquesUsed,
        this.session!.ideaCount,
        domainDistribution,
      );
      systemPrompt = 'You are a helpful assistant that generates structured JSON. Be thorough and specific. Output ONLY valid JSON.';
    } else {
      prompt = buildSynthesisPrompt(
        this.session!.idea,
        this.session!.focus,
        this.session!.turns,
        this.session!.language,
      );
      systemPrompt = 'You are a helpful assistant that generates structured JSON. Be thorough and specific.';
    }

    const raw = await this.llm.generate(prompt, systemPrompt, undefined, { maxTokens: 4000, temperature: 0.5 });
    const output = parseSynthesisResponse(raw);

    if (output) {
      // Security: sanitize LLM output before storing & sending to client
      const safeOutput = sanitizeBrainstormOutput(output);
      this.session!.output = safeOutput as unknown as BrainstormOutput;

      // Save synthesis as turn
      const synthesisTurn: BrainstormTurn = {
        id: this.generateId(),
        role: 'synthesis',
        content: JSON.stringify(safeOutput),
        metadata: { type: 'synthesis' },
        createdAt: new Date(),
      };
      this.session!.turns.push(synthesisTurn);

      yield { type: 'synthesis_done', output: safeOutput as unknown as BrainstormOutput };
    } else {
      // Fallback: try with a simpler prompt
      const fallbackPrompt = prompt + '\n\nIMPORTANT: Return ONLY valid JSON, no other text.';
      const fallbackRaw = await this.llm.generate(fallbackPrompt, 'You are a helpful assistant that generates structured JSON. Output ONLY JSON, no markdown.', undefined, { maxTokens: 3000, temperature: 0.3 });
      const fallbackOutput = parseSynthesisResponse(fallbackRaw);

      if (fallbackOutput) {
        const safeFallback = sanitizeBrainstormOutput(fallbackOutput);
        this.session!.output = safeFallback as unknown as BrainstormOutput;
        yield { type: 'synthesis_done', output: safeFallback as unknown as BrainstormOutput };
      } else {
        // Last resort: create minimal output
        this.session!.output = {
          summary: 'Brainstorm synthesis failed. Please try again.',
          strengths: [],
          weaknesses: [],
          opportunities: [],
          risks: [],
          suggestions: [],
          unansweredQuestions: [],
          nextSteps: [],
        };
        yield { type: 'synthesis_done', output: this.session!.output };
      }
    }
  }

  // ── Revise Section ──

  async *reviseSection(
    section: BrainstormOutputSection,
    instruction: string,
  ): AsyncGenerator<BrainstormStreamEvent> {
    this.requireSession();
    if (!this.session!.output) throw new Error('No output to revise');

    const oldPhase = this.session!.phase;
    this.session!.phase = 'revision';
    yield { type: 'phase_change', oldPhase, newPhase: 'revision' };

    const original = (this.session!.output[section] as string[]) ?? [];
    const relevantTurns = this.session!.turns.filter(t =>
      t.role === 'agent' || t.role === 'user'
    );

    const prompt = buildRevisionPrompt(
      this.session!.idea,
      section,
      original,
      instruction,
      relevantTurns,
      this.session!.language,
    );

    const raw = await this.llm.generate(prompt, 'You are a helpful assistant that generates structured JSON arrays. Output ONLY a JSON array of strings, no markdown.', undefined, { maxTokens: 2000, temperature: 0.5 });
    const revised = parseRevisionResponse(raw);

    // Security: sanitize LLM output before storing
    let finalRevised = revised ? sanitizeStringArray(revised) : sanitizeStringArray(original);

    const revision: BrainstormRevision = {
      section,
      instruction,
      original: sanitizeStringArray([...original]),
      revised: [...finalRevised],
      createdAt: new Date(),
    };

    this.session!.revisions.push(revision);
    this.session!.output[section] = finalRevised as never;

    yield { type: 'revision_done', revision };
  }

  // ── Continue Discussion (from synthesis back to discussion) ──

  returnToDiscussion(): void {
    this.requireSession();
    this.session!.phase = this.session!.isBmadMode ? 'exploration' : 'discussion';
    this.session!.output = null;
    this.session!.autoContinueCount = 0;
  }

  // ── BMAD: Next Technique ──

  nextTechnique(): { oldTechnique: string | null; newTechnique: string | null; allUsed: boolean } {
    this.requireSession();
    if (!this.session!.isBmadMode || this.session!.selectedTechniques.length === 0) {
      return { oldTechnique: null, newTechnique: null, allUsed: true };
    }

    const current = this.session!.selectedTechniques[this.session!.currentTechniqueIndex];
    const nextIndex = this.session!.currentTechniqueIndex + 1;

    if (nextIndex >= this.session!.selectedTechniques.length) {
      return { oldTechnique: current?.name ?? null, newTechnique: null, allUsed: true };
    }

    this.session!.currentTechniqueIndex = nextIndex;
    this.session!.coachingCycle = 0; // reset coaching cycle for new technique
    const next = this.session!.selectedTechniques[nextIndex];

    return { oldTechnique: current?.name ?? null, newTechnique: next?.name ?? null, allUsed: false };
  }

  // ── BMAD: Get Current Technique ──

  getCurrentTechnique(): BrainstormTechnique | null {
    if (!this.session?.isBmadMode) return null;
    return this.session.selectedTechniques[this.session.currentTechniqueIndex] ?? null;
  }

  // ── BMAD: Phase Transition Logic ──

  private updateBmadPhase(): boolean {
    const s = this.session!;
    const turnRatio = s.currentTurn / s.maxTurns;

    // exploration → pattern_recognition at ~40% of turns
    if (s.phase === 'exploration' && turnRatio >= 0.4) {
      s.phase = 'pattern_recognition';
      return false;
    }

    // pattern_recognition → development at ~60%
    if (s.phase === 'pattern_recognition' && turnRatio >= 0.6) {
      s.phase = 'development';
      return false;
    }

    // Auto-rotate technique every N ideas
    if (s.ideaCount > 0 && s.ideaCount % this.config.ideasPerTechnique === 0) {
      const result = this.nextTechnique();
      if (result.allUsed && s.phase === 'development' && turnRatio >= 0.85) {
        // All techniques used and near end → synthesize
        return true;
      }
    }

    // development → synthesize at maxTurns
    if (s.phase === 'development' && s.currentTurn >= s.maxTurns) {
      return true;
    }

    return false;
  }

  // ── BMAD: Infer Domain from message content ──

  private inferDomain(message: string): import('../types/brainstorm.types').BrainstormDomain {
    const lower = message.toLowerCase();
    const domainKeywords: Record<string, string[]> = {
      ux: ['user', 'ux', 'ui', 'experience', 'interface', 'design', 'usability', 'accessibility', 'pengguna', 'tampilan'],
      technical: ['code', 'api', 'database', 'server', 'architecture', 'engine', 'algorithm', 'teknis', 'backend', 'frontend'],
      business: ['market', 'revenue', 'customer', 'profit', 'monetiz', 'business', 'roi', 'bisnis', 'pasar', 'pendapatan'],
      edge_cases: ['edge case', 'corner case', 'what if', 'exception', 'failure', 'unlikely', 'kasus langka'],
      social_impact: ['social', 'community', 'society', 'ethics', 'impact', 'equity', 'sosial', 'dampak', 'masyarakat'],
      physics: ['physical', 'hardware', 'sensor', 'location', 'device', 'battery', 'network', 'fisik', 'perangkat'],
      emotional: ['feel', 'emotion', 'fear', 'hope', 'trust', 'anxiety', 'motivation', 'perasaan', 'takut', 'harap'],
      strategic: ['strategy', 'long-term', 'vision', 'roadmap', 'scale', 'growth', 'strategi', 'jangka panjang', 'visi'],
    };

    for (const [domain, keywords] of Object.entries(domainKeywords)) {
      if (keywords.some(k => lower.includes(k))) {
        return domain as import('../types/brainstorm.types').BrainstormDomain;
      }
    }

    // Default: cycle through underrepresented domains
    const counts: Record<string, number> = {};
    for (const d of ['ux', 'technical', 'business', 'edge_cases', 'social_impact', 'physics', 'emotional', 'strategic']) {
      counts[d] = 0;
    }
    for (const d of this.session?.ideaDomains ?? []) {
      counts[d] = (counts[d] ?? 0) + 1;
    }
    const sorted = Object.entries(counts).sort((a, b) => a[1] - b[1]);
    return sorted[0][0] as import('../types/brainstorm.types').BrainstormDomain;
  }

  // ── End ──

  end(): BrainstormSession {
    this.requireSession();
    this.session!.phase = 'done';
    return { ...this.session! };
  }

  // ── Getters ──

  getSession(): BrainstormSession | null {
    return this.session ? { ...this.session } : null;
  }

  getPhase(): BrainstormPhase {
    return this.session?.phase ?? 'idle';
  }

  getTurns(): BrainstormTurn[] {
    return this.session?.turns ?? [];
  }

  getOutput(): BrainstormOutput | null {
    return this.session?.output ?? null;
  }

  getRevisions(): BrainstormRevision[] {
    return this.session?.revisions ?? [];
  }

  shouldForceSynthesize(): boolean {
    if (!this.session) return false;
    if (this.session.isBmadMode) {
      return (
        (this.session.phase === 'development' || this.session.phase === 'pattern_recognition') &&
        this.session.currentTurn >= this.session.maxTurns
      );
    }
    return (
      this.session.phase === 'discussion' &&
      this.session.currentTurn >= this.session.maxTurns
    );
  }

  // ── Private ──

  private requireSession(): void {
    if (!this.session) throw new Error('BrainstormEngine not initialized. Call init() first.');
  }

  private buildPromptContext(agent: BrainstormAgent): BrainstormPromptContext {
    const s = this.session!;

    const recentTurns = s.turns.slice(-this.config.contextWindowSize);

    // Build thread context — who was mentioned/replied-to and hasn't responded
    const lastAgentTurn = [...s.turns].reverse().find(t => t.role === 'agent');
    const lastUserTurn = [...s.turns].reverse().find(t => t.role === 'user');
    const pendingReplies: string[] = [];

    if (lastAgentTurn) {
      const targets = [
        ...(lastAgentTurn.replyTo ? [lastAgentTurn.replyTo] : []),
        ...(lastAgentTurn.mentions ?? []),
      ];
      for (const target of targets) {
        const targetNorm = target.toLowerCase().replace(/[^a-z0-9]/g, '');
        const agentNorm = agent.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (targetNorm === agentNorm) {
          pendingReplies.push(target);
        }
      }
    }

    return {
      topic: s.idea,
      focus: s.focus,
      agent,
      allAgents: s.agents,
      recentTurns,
      phase: s.phase,
      language: s.language,
      turnCount: s.currentTurn,
      maxTurns: s.maxTurns,
      pendingReplies,
      lastUserMessage: lastUserTurn?.content,
      // BMAD fields
      currentTechnique: s.isBmadMode ? (s.selectedTechniques[s.currentTechniqueIndex] ?? undefined) : undefined,
      ideaCount: s.isBmadMode ? s.ideaCount : undefined,
      ideaDomains: s.isBmadMode ? s.ideaDomains : undefined,
      coachingCycle: s.isBmadMode ? s.coachingCycle : undefined,
      isBmadMode: s.isBmadMode,
    };
  }

  /** Build multi-turn conversation messages for LLM API (gives agent memory of past turns) */
  private buildConversationMessages(): Array<{ role: 'user' | 'assistant'; content: string }> {
    if (!this.session) return [];
    const recent = this.session.turns.slice(-16);
    return recent.map(turn => ({
      role: turn.role === 'user' ? 'user' as const : 'assistant' as const,
      content: turn.role === 'agent'
        ? `${turn.agentName} (${turn.agentRole}): ${turn.content}`
        : turn.content,
    }));
  }

  private generateId(): string {
    return `bs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}
