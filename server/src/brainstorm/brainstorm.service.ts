import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Debate as DebateEntity, Agent as AgentEntity, Turn as TurnEntity } from '../entities';
import { BrainstormEngine } from '../engine/brainstorm-engine';
import type { BrainstormStreamEvent } from '../engine/brainstorm-engine';
import type {
  StartBrainstormDto,
  BrainstormMessageDto,
  BrainstormSession,
  BrainstormOutput,
  BrainstormOutputSection,
  BrainstormRevision,
  BrainstormHistoryItem,
  BrainstormTurn,
  BrainstormApproach,
  BrainstormTechnique,
} from '../types/brainstorm.types';
import type { LLMConfig } from '../engine/llm-client';
import { sanitizeTopic, sanitizeInput } from '../common/utils/input-sanitizer';
import { selectTechniques, getAllTechniques, getTechniqueById } from '../engine/technique-selector';

// ── Active session storage ──

interface ActiveBrainstorm {
  engine: BrainstormEngine;
  userId: string;
  debateId: string;
  idea: string;
  agentDbIds: Map<string, string>;
  createdAt: Date;
}

// ── DTOs ──

export class StartBrainstormBody {
  idea!: string;
  agents?: string[];
  focus?: string;
  language?: 'id' | 'en';
  approach?: BrainstormApproach;
  selectedTechniques?: string[];
}

// Default brainstorm trio: Builder + Challenger + Innovator
const DEFAULT_BRAINSTORM_AGENTS = ['the-architect', 'the-skeptic', 'the-visionary'];

export class BrainstormActionBody {
  type!: 'continue' | 'reply' | 'revise' | 'end' | 'next_technique' | 'party';
  text?: string;
  revision?: {
    section: BrainstormOutputSection;
    instruction: string;
  };
}

// ── Service ──

@Injectable()
export class BrainstormService {
  private activeSessions = new Map<string, ActiveBrainstorm>();

  constructor(
    @InjectRepository(DebateEntity)
    private readonly debateRepo: Repository<DebateEntity>,
    @InjectRepository(AgentEntity)
    private readonly agentRepo: Repository<AgentEntity>,
    @InjectRepository(TurnEntity)
    private readonly turnRepo: Repository<TurnEntity>,
  ) {}

  // ── Start Brainstorm ────────────────────────────────────────────

  async startBrainstorm(userId: string, body: StartBrainstormBody) {
    if (!body.idea?.trim()) {
      throw new BadRequestException('Idea is required');
    }

    // Use provided agents or default trio
    const agents = body.agents?.length ? body.agents : DEFAULT_BRAINSTORM_AGENTS;

    if (agents.length > 5) {
      throw new BadRequestException('Maximum 5 agents per brainstorm');
    }

    // Security: sanitize topic
    const topicSanitized = sanitizeTopic(body.idea);
    if (topicSanitized.blocked) {
      throw new BadRequestException(topicSanitized.reason ?? 'Topic contains disallowed content');
    }
    const idea = topicSanitized.sanitized;

    const dto: StartBrainstormDto = {
      idea: idea,
      agents: agents,
      focus: body.focus?.trim(),
      language: body.language ?? 'id',
      approach: body.approach,
      selectedTechniques: body.selectedTechniques,
    };

    // Select techniques based on approach (BMAD)
    const techniques = body.approach
      ? selectTechniques(body.approach, idea, body.selectedTechniques)
      : [];

    // Create engine
    const engine = new BrainstormEngine(this.createLLMConfig());

    // Create a preliminary session ID (will be replaced by DB UUID)
    const tempId = `temp_${Date.now()}`;
    const session = engine.init(dto, tempId, techniques);

    // Save debate to DB
    const debateEntity = this.debateRepo.create({
      user_id: userId,
      mode: 'brainstorm',
      topic: idea,
      status: 'active',
      current_turn: 0,
      max_turns: session.maxTurns,
      started_at: new Date(),
    });
    const savedDebate = await this.debateRepo.save(debateEntity);

    // Re-init engine with real DB ID
    engine.init(dto, savedDebate.id, techniques);
    engine.start();

    // Save agents to DB
    const agentDbIds = new Map<string, string>();
    for (const agent of session.agents) {
      const agentEntity = this.agentRepo.create({
        debate_id: savedDebate.id,
        persona_id: agent.id,
        name: agent.name,
        role: agent.role,
        tension: 0,
        alignment: 0,
        trust: 50,
        patience: Math.round(agent.config.patience),
        aggressiveness: Math.round(agent.config.aggressiveness),
        influence_power: Math.round(agent.config.influence_power),
        style: agent.config.style as 'strategic' | 'aggressive' | 'calm' | 'analytical' | 'emotional',
      });
      const savedAgent = await this.agentRepo.save(agentEntity);
      agentDbIds.set(agent.name, savedAgent.id);
    }

    // Store active session
    this.activeSessions.set(savedDebate.id, {
      engine,
      userId,
      debateId: savedDebate.id,
      idea: body.idea.trim(),
      agentDbIds,
      createdAt: new Date(),
    });

    return {
      id: savedDebate.id,
      userId,
      idea: body.idea.trim(),
      focus: body.focus?.trim(),
      language: dto.language,
      agents: session.agents.map(a => ({
        id: a.id,
        name: a.name,
        role: a.role,
      })),
      phase: engine.getPhase(),
      maxTurns: session.maxTurns,
      // BMAD fields
      approach: dto.approach,
      selectedTechniques: techniques,
      currentTechniqueIndex: session.currentTechniqueIndex ?? 0,
    };
  }

  // ── Get Brainstorm ──────────────────────────────────────────────

  async getBrainstorm(id: string) {
    const active = this.activeSessions.get(id);
    if (active) {
      const session = active.engine.getSession();
      if (!session) throw new NotFoundException('Session not found');

      return {
        id,
        idea: session.idea,
        focus: session.focus,
        language: session.language,
        phase: session.phase,
        agents: session.agents.map(a => ({
          id: a.id,
          name: a.name,
          role: a.role,
        })),
        turns: session.turns.map(t => this.formatTurn(t)),
        output: session.output,
        revisions: session.revisions,
        currentTurn: session.currentTurn,
        maxTurns: session.maxTurns,
      };
    }

    // Load from DB (inactive session)
    return this.loadFromDB(id);
  }

  // ── Process Action ──────────────────────────────────────────────

  async *processAction(id: string, body: BrainstormActionBody): AsyncGenerator<BrainstormStreamEvent> {
    const active = this.activeSessions.get(id);
    if (!active) throw new NotFoundException('Active brainstorm session not found');

    const engine = active.engine;

    switch (body.type) {
      case 'continue': {
        const count = active.engine.getSession()?.agents.length && active.engine.getSession()!.agents.length >= 4 ? 2 : 1;
        for await (const event of engine.generateMultiResponse(count)) {
          // Save agent turn to DB
          if (event.type === 'agent_done') {
            const session = engine.getSession();
            if (session) {
              const lastTurn = session.turns[session.turns.length - 1];
              await this.saveTurnToDB(id, active.agentDbIds, lastTurn);
            }
          }
          yield event;
        }
        break;
      }

      case 'reply': {
        if (!body.text?.trim()) {
          throw new BadRequestException('Reply text is required');
        }
        for await (const event of engine.processUserReply(body.text)) {
          if (event.type === 'agent_done') {
            const session = engine.getSession();
            if (session) {
              const lastTurn = session.turns[session.turns.length - 1];
              await this.saveTurnToDB(id, active.agentDbIds, lastTurn);
            }
          }
          yield event;
        }
        break;
      }

      case 'revise': {
        if (!body.revision?.section || !body.revision?.instruction) {
          throw new BadRequestException('Revision section and instruction are required');
        }
        for await (const event of engine.reviseSection(
          body.revision.section,
          body.revision.instruction,
        )) {
          yield event;
        }
        break;
      }

      case 'end': {
        const session = engine.end();
        // Save all remaining turns to DB
        for (const turn of session.turns) {
          if (turn.role === 'agent' || turn.role === 'user') {
            await this.saveTurnToDB(id, active.agentDbIds, turn);
          }
        }
        // Save output as synthesis turn
        if (session.output) {
          await this.saveSynthesisToDB(id, session.output);
        }

        // Update debate status
        await this.debateRepo.update(id, {
          status: 'finished',
          finished_at: new Date(),
          result: {
            output: session.output ?? undefined,
            revisions: session.revisions,
          },
        });

        // Clean up
        this.activeSessions.delete(id);

        yield {
          type: 'brainstorm_ended',
          data: {
            output: session.output,
            revisions: session.revisions,
          },
        };
        break;
      }
      case 'next_technique': {
        // BMAD: switch to next brainstorm technique
        const result = engine.nextTechnique();
        yield {
          type: 'technique_change' as const,
          oldTechnique: result.oldTechnique,
          newTechnique: result.newTechnique,
          ideaCount: engine.getSession()?.ideaCount,
          currentTechnique: engine.getCurrentTechnique(),
        } as BrainstormStreamEvent;
        break;
      }

      case 'party': {
        // Party mode: loop all agents until technique completion or max turns
        const maxPartyTurns = Math.min(
          (engine.getSession()?.maxTurns ?? 20) - (engine.getSession()?.currentTurn ?? 0),
          12,
        );

        for (let i = 0; i < maxPartyTurns; i++) {
          const count = active.engine.getSession()?.agents.length && active.engine.getSession()!.agents.length >= 4 ? 2 : 1;
          for await (const event of engine.generateMultiResponse(count)) {
            if (event.type === 'agent_done') {
              const session = engine.getSession();
              if (session) {
                const lastTurn = session.turns[session.turns.length - 1];
                await this.saveTurnToDB(id, active.agentDbIds, lastTurn);
              }
            }
            yield event;
          }

          const session = engine.getSession();
          if (!session) break;
          if (session.currentTurn >= session.maxTurns) break;

          await new Promise(r => setTimeout(r, 100));
        }
        break;
      }
    }
  }

  // ── Continue After Synthesis ────────────────────────────────────

  async continueDiscussion(id: string) {
    const active = this.activeSessions.get(id);
    if (!active) throw new NotFoundException('Active brainstorm session not found');

    active.engine.returnToDiscussion();

    return {
      phase: active.engine.getPhase(),
      turnCount: active.engine.getSession()?.currentTurn ?? 0,
    };
  }

  // ── Synthesize ──────────────────────────────────────────────────

  async *synthesize(id: string): AsyncGenerator<BrainstormStreamEvent> {
    const active = this.activeSessions.get(id);
    if (!active) throw new NotFoundException('Active brainstorm session not found');

    for await (const event of active.engine.synthesize()) {
      yield event;
    }

    // Save synthesis to DB
    const output = active.engine.getOutput();
    if (output) {
      await this.saveSynthesisToDB(id, output);
    }
  }

  // ── Get History ─────────────────────────────────────────────────

  async getHistory(userId: string): Promise<BrainstormHistoryItem[]> {
    const debates = await this.debateRepo.find({
      where: {
        user_id: userId,
        mode: 'brainstorm',
      },
      order: { started_at: 'DESC' },
    });

    return debates.map(d => {
      const result = d.result as Record<string, unknown> | null;
      const output = (result?.output ?? null) as BrainstormOutput | null;
      return {
        id: d.id,
        idea: d.topic,
        phase: 'done' as const,
        agentCount: 0,
        output,
        createdAt: d.started_at ?? new Date(),
        finishedAt: d.status === 'finished' ? (d.finished_at ?? new Date()) : null,
      };
    });
  }

  // ── End Session (cleanup) ───────────────────────────────────────

  async endSession(id: string) {
    const active = this.activeSessions.get(id);
    if (!active) return;

    const session = active.engine.end();

    await this.debateRepo.update(id, {
      status: 'finished',
      finished_at: new Date(),
      result: {
        output: session.output ?? undefined,
        revisions: session.revisions,
      },
    });

    this.activeSessions.delete(id);
  }

  // ── Private ─────────────────────────────────────────────────────

  private async saveTurnToDB(
    debateId: string,
    agentDbIds: Map<string, string>,
    turn: BrainstormTurn,
  ) {
    // Check if already saved (by id)
    const existing = await this.turnRepo.findOne({
      where: { debate_id: debateId, content: turn.content.substring(0, 100) },
    });
    if (existing) return;

    let turnType: TurnEntity['turn_type'];
    switch (turn.role) {
      case 'user': turnType = 'brainstorm_user'; break;
      case 'agent': turnType = 'brainstorm_agent'; break;
      case 'synthesis': turnType = 'synthesis'; break;
      case 'revision': turnType = 'revision'; break;
      default: turnType = 'system';
    }

    const turnEntity = this.turnRepo.create({
      debate_id: debateId,
      agent_id: turn.agentName ? (agentDbIds.get(turn.agentName) ?? null) : null,
      turn_number: 0, // will be updated
      content: turn.content,
      turn_type: turnType,
      tension_before: 0,
      tension_after: 0,
      alignment_snapshot: {},
      metadata: {
        agentRole: turn.agentRole,
        mentions: turn.mentions,
        replyTo: turn.replyTo,
      },
    });
    await this.turnRepo.save(turnEntity);

    // Update debate turn counter
    const session = this.activeSessions.get(debateId);
    if (session) {
      const s = session.engine.getSession();
      if (s) {
        await this.debateRepo.update(debateId, { current_turn: s.currentTurn });
      }
    }
  }

  private async saveSynthesisToDB(debateId: string, output: BrainstormOutput) {
    const turnEntity = this.turnRepo.create({
      debate_id: debateId,
      agent_id: null,
      turn_number: 0,
      content: JSON.stringify(output),
      turn_type: 'synthesis',
      tension_before: 0,
      tension_after: 0,
      alignment_snapshot: {},
      metadata: { type: 'synthesis' },
    });
    await this.turnRepo.save(turnEntity);
  }

  private async loadFromDB(id: string) {
    const debate = await this.debateRepo.findOne({ where: { id } });
    if (!debate) throw new NotFoundException('Brainstorm not found');

    const agents = await this.agentRepo.find({ where: { debate_id: id } });
    const turns = await this.turnRepo.find({
      where: { debate_id: id },
      order: { created_at: 'ASC' },
    });

    const result = debate.result as Record<string, unknown> | null;
    const output = result?.output ?? null;
    const revisions = result?.revisions ?? [];

    return {
      id: debate.id,
      idea: debate.topic,
      focus: null,
      language: 'id' as const,
      phase: debate.status === 'active' ? 'done' as const : 'done' as const,
      agents: agents.map(a => ({
        id: a.persona_id,
        name: a.name,
        role: a.role,
      })),
      turns: turns.map(t => ({
        id: t.id,
        role: t.turn_type === 'brainstorm_user' ? 'user' as const
          : t.turn_type === 'brainstorm_agent' ? 'agent' as const
          : t.turn_type === 'synthesis' ? 'synthesis' as const
          : 'system' as const,
        agentName: t.agent_id ? agents.find(a => a.id === t.agent_id)?.name : undefined,
        content: t.content,
        mentions: (t.metadata?.mentions as string[]) ?? [],
        replyTo: (t.metadata?.replyTo as string) ?? undefined,
        createdAt: t.created_at,
      })),
      output,
      revisions,
      currentTurn: debate.current_turn,
      maxTurns: debate.max_turns,
    };
  }

  private formatTurn(turn: BrainstormTurn): Record<string, unknown> {
    return {
      id: turn.id,
      role: turn.role,
      agentName: turn.agentName,
      agentRole: turn.agentRole,
      content: turn.content,
      mentions: turn.mentions,
      replyTo: turn.replyTo,
      createdAt: turn.createdAt,
    };
  }

  private createLLMConfig(): LLMConfig {
    return {
      provider: 'openrouter',
      apiKey: process.env.LLM_API_KEY ?? '',
      model: process.env.LLM_MODEL ?? 'google/gemini-2.0-flash-001',
      baseUrl: process.env.LLM_BASE_URL ?? 'https://openrouter.ai/api/v1',
      fallbackModels: (process.env.LLM_FALLBACK_MODELS ?? '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
    };
  }
}
