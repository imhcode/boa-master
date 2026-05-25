import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Debate as DebateEntity, Agent as AgentEntity, Turn as TurnEntity, Score as ScoreEntity } from '../entities';
import { RoomRelation as RoomRelationEntity, RoomEvent as RoomEventEntity } from '../entities';
import { User as UserEntity } from '../entities';
import { PERSONAS } from '../data/personas';
import { DebateEngine, DebateEngineConfig } from '../engine/debate-engine';
import type { LLMConfig } from '../engine/llm-client';
import type { DebateMode } from '../types/debate.types';
import type { TurnResult } from '../engine/types';
import type { StreamChunk } from '../engine/types';
import { scoreTurn, calculateFinalScore, calculateDebateResult, calculateLevel, type TurnScore } from '../engine/scoring';
import { sanitizeTopic, sanitizeInput } from '../common/utils/input-sanitizer';

// ─── Types ──────────────────────────────────────────────────────────

interface ActiveDebate {
  engine: DebateEngine;
  userId: string;
  debateId: string;
  topic: string;
  mode: DebateMode;
  turnScores: TurnScore[];
  survivedAutoAttacks: number;
  counteredLastStand: boolean;
  wasLosing: boolean;
  createdAt: Date;
  agentDbIds: Map<string, string>;
}

// ─── DTOs ───────────────────────────────────────────────────────────

export class StartDebateBody {
  idea!: string;
  agents!: string[] | undefined;
  mode?: '1v1' | 'multi' | 'ally';
  roles?: Record<string, 'ally' | 'opponent'>;
  language?: 'id' | 'en';
}

export class QuickMatchBody {
  idea?: string;
  language?: 'id' | 'en';
}

export class ActionBody {
  type!: 'counter' | 'defend' | 'calm' | 'walk_out';
  targetAgent?: string;
  message?: string;
}

// ─── Service ────────────────────────────────────────────────────────

@Injectable()
export class DebateService {
  private activeDebates = new Map<string, ActiveDebate>();
  private static readonly DEBATE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(DebateEntity)
    private readonly debateRepo: Repository<DebateEntity>,
    @InjectRepository(AgentEntity)
    private readonly agentRepo: Repository<AgentEntity>,
    @InjectRepository(TurnEntity)
    private readonly turnRepo: Repository<TurnEntity>,
    @InjectRepository(ScoreEntity)
    private readonly scoreRepo: Repository<ScoreEntity>,
    @InjectRepository(RoomRelationEntity)
    private readonly roomRelationRepo: Repository<RoomRelationEntity>,
    @InjectRepository(RoomEventEntity)
    private readonly roomEventRepo: Repository<RoomEventEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {
    // Cleanup expired debates every 10 minutes
    this.cleanupInterval = setInterval(
      () => this.cleanupExpiredDebates(),
      10 * 60 * 1000,
    );
  }

  /** Remove stale debates that exceeded TTL (user disconnected without ending) */
  private cleanupExpiredDebates(): void {
    const now = Date.now();
    const expired: string[] = [];
    for (const [id, debate] of this.activeDebates) {
      const age = now - debate.createdAt.getTime();
      if (age > DebateService.DEBATE_TTL_MS) {
        expired.push(id);
      }
    }
    for (const id of expired) {
      this.activeDebates.delete(id);
    }
    if (expired.length > 0) {
      console.log(`[DebateService] Cleaned up ${expired.length} expired debate(s): ${expired.join(', ')}`);
    }
  }

  // ── Start Debate ─────────────────────────────────────────────────

  async startDebate(userId: string, dto: StartDebateBody) {
    if (!dto.idea?.trim()) {
      throw new BadRequestException('Idea is required');
    }
    if (!dto.agents?.length) {
      throw new BadRequestException('At least one agent is required');
    }
    if (dto.agents.length > 4) {
      throw new BadRequestException('Maximum 4 agents per debate');
    }

    // Validate persona IDs
    for (const agentId of dto.agents) {
      const found = PERSONAS.find(p => p.key === agentId || p.name === agentId);
      if (!found) {
        throw new BadRequestException(`Persona not found: ${agentId}`);
      }
    }

    // Ally mode validation: must have at least 1 ally + 1 opponent
    if (dto.mode === 'ally' && dto.roles) {
      const roleValues = Object.values(dto.roles);
      const allyCount = roleValues.filter(r => r === 'ally').length;
      const foeCount = roleValues.filter(r => r === 'opponent').length;
      if (allyCount < 1 || foeCount < 1) {
        throw new BadRequestException('Ally mode requires at least 1 ally and 1 opponent');
      }
    }

    // Security: sanitize topic
    const topicSanitized = sanitizeTopic(dto.idea);
    if (topicSanitized.blocked) {
      throw new BadRequestException(topicSanitized.reason ?? 'Topic contains disallowed content');
    }
    const idea = topicSanitized.sanitized;

    // Create engine
    const engineConfig: DebateEngineConfig = {
      engine: undefined as never, // uses defaults
      llm: this.createLLMConfig(),
    };
    const engine = new DebateEngine(engineConfig);

    const mode: DebateMode = dto.mode === 'multi' ? 'multi' : dto.mode === 'ally' ? 'ally' : '1v1';
    engine.init(dto.agents, idea, '', mode, false, dto.language ?? 'id', dto.roles);

    // Save to DB
    const debateEntity = this.debateRepo.create({
      user_id: userId,
      mode: this.mapModeToEntity(mode),
      topic: idea,
      status: 'active',
      current_turn: 0,
      max_turns: 30,
      started_at: new Date(),
    });
    const savedDebate = await this.debateRepo.save(debateEntity);

    // Save agents to DB and build name→DB-ID map
    const agents = engine.getAgents();
    const agentDbIds = new Map<string, string>();
    for (const agent of agents) {
      const agentEntity = this.agentRepo.create({
        debate_id: savedDebate.id,
        persona_id: agent.id,
        name: agent.name,
        role: agent.mode === 'ally' ? 'ally' as const : 'opponent' as const,
        tension: agent.tension,
        alignment: agent.alignment,
        trust: agent.trust,
        patience: Math.round(agent.config.patience * 100),
        aggressiveness: Math.round(agent.config.aggressiveness * 100),
        influence_power: Math.round(agent.config.influence_power * 100),
        style: agent.config.style as 'strategic' | 'aggressive' | 'calm' | 'analytical' | 'emotional',
      });
      const savedAgent = await this.agentRepo.save(agentEntity);
      agentDbIds.set(agent.name, savedAgent.id);
    }

    // Initialize room relations for all agent pairs (use DB IDs)
    const savedAgents = await this.agentRepo.find({ where: { debate_id: savedDebate.id } });
    for (let i = 0; i < savedAgents.length; i++) {
      for (let j = i + 1; j < savedAgents.length; j++) {
        const relation = this.roomRelationRepo.create({
          debate_id: savedDebate.id,
          source_agent_id: savedAgents[i].id,
          target_agent_id: savedAgents[j].id,
          relation_type: 'neutral',
          strength: 0,
        });
        await this.roomRelationRepo.save(relation);
      }
      const userRelation = this.roomRelationRepo.create({
        debate_id: savedDebate.id,
        source_agent_id: savedAgents[i].id,
        target_agent_id: null,
        relation_type: 'neutral',
        strength: 0,
      });
      await this.roomRelationRepo.save(userRelation);
    }

    // Store active debate
    this.activeDebates.set(savedDebate.id, {
      engine,
      userId,
      debateId: savedDebate.id,
      topic: dto.idea,
      mode,
      turnScores: [],
      survivedAutoAttacks: 0,
      counteredLastStand: false,
      wasLosing: false,
      createdAt: new Date(),
      agentDbIds,
    });

    return {
      id: savedDebate.id,
      userId,
      topic: dto.idea,
      mode,
      agents: agents.map(a => ({
        id: a.id,
        name: a.name,
        tension: a.tension,
        alignment: a.alignment,
        trust: a.trust,
        mode: a.mode,
      })),
      session: engine.getSessionState(),
      user: engine.getUserState(),
      status: 'active',
    };
  }

  // ── Quick Match ─────────────────────────────────────────────────

  private readonly QUICK_TOPICS = [
    'Social media does more harm than good to democracy',
    'Artificial intelligence will replace most jobs within 20 years',
    'Universal basic income should be a human right',
    'Climate change requires immediate radical action, not gradual reform',
    'Space exploration is a waste of Earth\'s resources',
    'Schools should teach financial literacy as a core subject',
    'Remote work is the future of most industries',
    'Genetic engineering of humans should be banned',
    'The voting age should be lowered to 16 globally',
    'Cancel culture undermines free speech and intellectual growth',
    'Public universities should be completely free for everyone',
    'Social media platforms should be held legally responsible for user content',
    'The death penalty should be abolished worldwide',
    'Gaming should be recognized as a legitimate professional sport',
    'Meat consumption should be significantly reduced to fight climate change',
    'Everyone should learn to code in school',
    'Electric vehicles are the ultimate solution to transportation pollution',
    'The four-day work week should become the global standard',
    'Artificial consciousness is possible and inevitable',
    'Free markets are better than government regulation at solving societal problems',
  ];

  private randomTopic(): string {
    return this.QUICK_TOPICS[Math.floor(Math.random() * this.QUICK_TOPICS.length)];
  }

  async quickMatch(userId: string, dto: QuickMatchBody) {
    // Filter to non-premium, easy/medium personas
    const pool = PERSONAS.filter(
      (p) => !p.is_premium && (p.difficulty === 'easy' || p.difficulty === 'medium'),
    );
    if (pool.length === 0) {
      throw new BadRequestException('No quick-match personas available');
    }

    const persona = pool[Math.floor(Math.random() * pool.length)];
    const topic = dto.idea?.trim() ? dto.idea.trim() : this.randomTopic();

    const result = await this.startDebate(userId, {
      idea: topic,
      agents: [persona.key],
      mode: '1v1',
      language: dto.language ?? 'id',
    });

    return {
      ...result,
      matchedPersona: {
        key: persona.key,
        name: persona.name,
        emoji: persona.emoji,
        difficulty: persona.difficulty,
      },
    };
  }

  // ── Get Debate ───────────────────────────────────────────────────

  async getDebate(id: string) {
    const active = this.activeDebates.get(id);
    if (active) {
      const agents = active.engine.getAgents();
      const turns = active.engine.getTurnHistory();

      return {
        id,
        topic: active.topic,
        idea: active.topic,
        mode: active.mode,
        status: 'active' as const,
        turnCount: active.engine.getSessionState()?.turn ?? 0,
        phase: active.engine.getSessionState()?.phase ?? 'user_turn',
        agents: agents.map(a => ({
          id: a.id,
          name: a.name,
          tension: a.tension,
          alignment: a.alignment,
          trust_to_user: a.trust,
          trust: a.trust,
          mode: a.mode,
          role: a.config.initialRole ?? (a.wasAlly ? 'ally' : 'opponent'),  // initial assigned role
          aggressiveness: a.config.aggressiveness,
          patience: a.config.patience,
          influence_power: a.config.influence_power,
          style: a.config.style,
          hasUsedAutoAttack: a.hasUsedAutoAttack ?? false,
          hasUsedLastStand: a.hasUsedLastStand ?? false,
        })),
        session: active.engine.getSessionState(),
        user: active.engine.getUserState(),
        turns: (turns ?? []).map((t: any, i: number) => ({
          id: t.id,
          turnNumber: t.turnNumber ?? i + 1,
          message: t.message ?? t.content,
          content: t.message ?? t.content,
          type: t.type,
          turnType: t.role === 'user' ? 'user' : t.role === 'agent' ? 'agent' : (t.type || 'system'),
          role: t.role,
          agentName: t.agentName ?? (t.role !== 'user' ? t.role : null),
          strength: t.strength,
          clash: t.clash,
          timestamp: t.timestamp ?? new Date().toISOString(),
        })),
      };
    }

    // Check DB for ended debate
    const debate = await this.debateRepo.findOne({
      where: { id },
      relations: ['agents', 'turns'],
    });
    if (!debate) {
      throw new NotFoundException('Debate not found');
    }

    const score = await this.scoreRepo.findOne({
      where: { debate_id: id },
    });

    return {
      id: debate.id,
      topic: debate.topic,
      idea: debate.topic,
      mode: debate.mode,
      status: debate.status,
      currentTurn: debate.current_turn,
      turnCount: debate.current_turn,
      phase: debate.status === 'finished' ? 'end' : 'user_turn',
      maxTurns: debate.max_turns,
      agents: debate.agents.map(a => ({
        id: a.id,
        name: a.name,
        personaId: a.persona_id,
        tension: a.tension,
        alignment: a.alignment,
        trust_to_user: a.trust,
        trust: a.trust,
        mode: a.role,
        role: a.role,  // initial assigned role from DB
        style: a.style,
        aggressiveness: (a.aggressiveness ?? 50) / 100,
        patience: (a.patience ?? 50) / 100,
        influence_power: (a.influence_power ?? 50) / 100,
        hasUsedAutoAttack: (a as any).hasUsedAutoAttack ?? false,
        hasUsedLastStand: (a as any).hasUsedLastStand ?? false,
      })),
      turns: debate.turns.map(t => {
        const agent = debate.agents.find(a => a.id === t.agent_id);
        return {
          id: t.id,
          turnNumber: t.turn_number,
          message: t.content,
          content: t.content,
          type: t.turn_type,
          role: t.turn_type === 'user' ? 'user' : 'agent',
          agentName: agent?.name || null,
          strength: t.turn_type === 'auto_attack' ? 'critical' : t.turn_type === 'last_stand' ? 'high' : 'medium',
          clash: t.turn_type === 'auto_attack' || t.turn_type === 'last_stand',
          tensionBefore: t.tension_before,
          tensionAfter: t.tension_after,
          timestamp: t.created_at?.toISOString() || null,
        };
      }),
      result: debate.result,
      score: score ? {
        logic: score.logic_score,
        defense: score.defense_score,
        consistency: score.consistency_score,
        total: score.total_score,
        xp: score.xp_gained,
      } : null,
    };
  }

  // ── Process Action ───────────────────────────────────────────────

  async processAction(id: string, userId: string, dto: ActionBody) {
    const active = this.activeDebates.get(id);
    if (!active) {
      throw new NotFoundException('Active debate not found. It may have ended.');
    }
    if (active.userId !== userId) {
      throw new BadRequestException('You are not part of this debate');
    }

    const validActions = ['counter', 'defend', 'calm', 'walk_out'];
    if (!dto.type || !validActions.includes(dto.type)) {
      throw new BadRequestException(`Invalid action. Must be one of: ${validActions.join(', ')}`);
    }

    // Determine message text for the engine
    let text = dto.message ?? '';
    if (text) {
      const msgSanitized = sanitizeInput(text, id);
      if (msgSanitized.blocked) {
        throw new BadRequestException(msgSanitized.reason ?? 'Message contains disallowed content');
      }
      text = msgSanitized.sanitized;
    }
    if (!text) {
      switch (dto.type) {
        case 'counter': text = '*counter-attack*'; break;
        case 'defend': text = '*defending position*'; break;
        case 'calm': text = '*calming down*'; break;
        case 'walk_out': text = ''; break;
      }
    }

    // Track state before action for scoring
    const agentsBefore = active.engine.getAgents();
    const userBefore = active.engine.getUserState();

    // Process via engine
    const result = await active.engine.processUserMessage(
      text,
      undefined,
      dto.type,
      dto.targetAgent,
    );

    // Track turn score
    const turnScore = scoreTurn(
      userBefore?.lastArgumentStrength ?? 'none',
      dto.type,
      true,
      false,
    );
    active.turnScores.push(turnScore);

    // Check events for auto attack survival / last stand counter
    if (result.events) {
      for (const event of result.events) {
        if (event.type === 'auto_attack') {
          active.survivedAutoAttacks++;
        }
        if (event.type === 'last_stand') {
          const data = event.data as unknown as Record<string, unknown>;
          if (data?.phase === 'dust' && dto.type === 'counter') {
            active.counteredLastStand = true;
          }
        }
      }
    }

    // Check if user was losing (majority opponents before this turn)
    const opponentsBefore = agentsBefore.filter(a => a.mode === 'opponent').length;
    const alliesBefore = agentsBefore.filter(a => a.mode === 'ally').length;
    if (opponentsBefore > alliesBefore && !active.wasLosing) {
      active.wasLosing = true;
    }

    // Save turn to DB (skip empty messages — e.g. LLM returned only <think/> tags)
    const messageToSave = result.message?.trim() ?? '';
    if (!messageToSave) {
      // Don't persist empty turns — update turn counter but skip DB insert
      const turnNumber = active.engine.getSessionState()?.turn ?? 0;
      await this.debateRepo.update(id, { current_turn: turnNumber });
      return result;
    }

    // Save turn to DB
    const turnNumber = active.engine.getSessionState()?.turn ?? 0;
    const turnEntity = this.turnRepo.create({
      debate_id: id,
      agent_id: result.agent?.name ? (active.agentDbIds.get(result.agent.name) ?? null) : null,
      turn_number: turnNumber,
      content: messageToSave,
      turn_type: result.type === 'auto_attack' ? 'auto_attack'
        : result.type === 'last_stand' ? 'last_stand'
        : 'agent',
      tension_before: userBefore?.hr ?? 80,
      tension_after: result.user?.hr ?? 80,
      alignment_snapshot: (result.agents ?? []).reduce(
        (acc, a) => ({ ...acc, [a.name]: a.alignment }),
        {} as Record<string, number>,
      ),
      metadata: {
        action: dto.type,
        targetType: result.type,
        events: result.events?.map(e => e.type) ?? [],
      },
    });
    await this.turnRepo.save(turnEntity);

    // Update debate turn counter
    await this.debateRepo.update(id, { current_turn: turnNumber });

    // Update agent states in DB
    const updatedAgents = result.agents ?? (result.agent ? [result.agent] : []);
    for (const agent of updatedAgents) {
      await this.agentRepo.update(
        { debate_id: id, name: agent.name },
        {
          tension: agent.tension,
          alignment: agent.alignment,
          trust: agent.trust,
          role: agent.mode === 'ally' ? 'ally' as const : 'opponent' as const,
          is_defeated: agent.mode === 'ally',
          state_snapshot: { ...agent },
        },
      );
    }

    // If debate ended, finalize
    if (result.type === 'ended') {
      const finalResult = await this.endDebate(id, userId);
      return {
        ...this.mapTurnResult(result),
        ended: true,
        result: finalResult,
      };
    }

    return {
      ...this.mapTurnResult(result),
      ended: false,
    };
  }

  // ── Process Action (Streaming) ─────────────────────────────────

  /**
   * Streaming variant of processAction.
   * Yields StreamChunk events: meta → text* → done.
   * DB saves happen internally when 'done' is yielded.
   */
  async *processActionStream(
    id: string,
    userId: string,
    dto: ActionBody,
  ): AsyncGenerator<StreamChunk & { ended?: boolean; result?: any }> {
    let active = this.activeDebates.get(id);

    // ── Rehydrate: rebuild engine from DB if missing in memory ──
    if (!active) {
      const debate = await this.debateRepo.findOne({
        where: { id },
        relations: ['agents', 'turns'],
      });
      if (!debate) {
        throw new NotFoundException('Debate not found');
      }
      if (debate.status === 'finished') {
        throw new NotFoundException('Debate already ended');
      }

      // Rebuild engine from DB data
      const personaIds = debate.agents.map(a => a.persona_id);
      const engineConfig: DebateEngineConfig = {
        engine: undefined as never,
        llm: this.createLLMConfig(),
      };
      const engine = new DebateEngine(engineConfig);
      const mode: DebateMode = debate.mode === '1v1' ? '1v1' : 'multi';
      engine.init(personaIds, debate.topic, '', mode, false, 'id');

      // Restore agent states from DB
      const engineAgents = engine.getAgents();
      for (const dbAgent of debate.agents) {
        const engineAgent = engineAgents.find(a => a.id === dbAgent.persona_id);
        if (engineAgent) {
          engineAgent.tension = dbAgent.tension;
          engineAgent.alignment = dbAgent.alignment;
          engineAgent.trust = dbAgent.trust;
          if (dbAgent.aggressiveness != null) engineAgent.config.aggressiveness = dbAgent.aggressiveness / 100;
          if (dbAgent.patience != null) engineAgent.config.patience = dbAgent.patience / 100;
          if (dbAgent.influence_power != null) engineAgent.config.influence_power = dbAgent.influence_power / 100;
        }
      }

      // Build agentDbIds map
      const agentDbIds = new Map<string, string>();
      for (const dbAgent of debate.agents) {
        agentDbIds.set(dbAgent.name, dbAgent.id);
      }

      active = {
        engine,
        userId: debate.user_id ?? '',
        debateId: id,
        topic: debate.topic,
        mode,
        turnScores: [],
        survivedAutoAttacks: 0,
        counteredLastStand: false,
        wasLosing: false,
        createdAt: debate.started_at ?? new Date(),
        agentDbIds,
      };
      this.activeDebates.set(id, active!);
    }

    if (!active || active.userId !== userId) {
      throw new BadRequestException('You are not part of this debate');
    }

    const validActions = ['counter', 'defend', 'calm', 'walk_out'];
    if (!dto.type || !validActions.includes(dto.type)) {
      throw new BadRequestException(`Invalid action. Must be one of: ${validActions.join(', ')}`);
    }

    let text = dto.message ?? '';
    if (!text) {
      switch (dto.type) {
        case 'counter': text = '*counter-attack*'; break;
        case 'defend': text = '*defending position*'; break;
        case 'calm': text = '*calming down*'; break;
        case 'walk_out': text = ''; break;
      }
    }

    const agentsBefore = active.engine.getAgents();
    const userBefore = active.engine.getUserState();

    // Stream from engine
    const stream = active.engine.processUserMessageStream(
      text,
      undefined,
      dto.type,
      dto.targetAgent,
    );

    let finalResult: TurnResult | null = null;

    for await (const chunk of stream) {
      if (chunk.type === 'done') {
        finalResult = chunk.result;

        // Track turn score
        const turnScore = scoreTurn(
          userBefore?.lastArgumentStrength ?? 'none',
          dto.type,
          true,
          false,
        );
        active.turnScores.push(turnScore);

        // Track special events
        if (finalResult.events) {
          for (const event of finalResult.events) {
            if (event.type === 'auto_attack') active.survivedAutoAttacks++;
            if (event.type === 'last_stand') {
              const data = event.data as unknown as Record<string, unknown>;
              if (data?.phase === 'dust' && dto.type === 'counter') {
                active.counteredLastStand = true;
              }
            }
          }
        }

        // Track losing state
        const opponentsBefore = agentsBefore.filter(a => a.mode === 'opponent').length;
        const alliesBefore = agentsBefore.filter(a => a.mode === 'ally').length;
        if (opponentsBefore > alliesBefore && !active.wasLosing) {
          active.wasLosing = true;
        }

        // Save turn to DB (skip empty messages — e.g. LLM returned only <think/> tags)
        const streamMsgToSave = finalResult.message?.trim() ?? '';
        if (!streamMsgToSave) {
          // Don't persist empty turns — update turn counter but skip DB insert
          const turnNumber = active.engine.getSessionState()?.turn ?? 0;
          await this.debateRepo.update(id, { current_turn: turnNumber });
          return; // already streamed, nothing more to do
        }

        // Save turn to DB
        const turnNumber = active.engine.getSessionState()?.turn ?? 0;
        const turnEntity = this.turnRepo.create({
          debate_id: id,
          agent_id: finalResult.agent?.name ? (active.agentDbIds.get(finalResult.agent.name) ?? null) : null,
          turn_number: turnNumber,
          content: streamMsgToSave,
      turn_type: finalResult.type === 'auto_attack' ? 'auto_attack'
        : finalResult.type === 'last_stand' ? 'last_stand'
        : 'agent',
          tension_before: userBefore?.hr ?? 80,
          tension_after: finalResult.user?.hr ?? 80,
          alignment_snapshot: (finalResult.agents ?? []).reduce(
            (acc, a) => ({ ...acc, [a.name]: a.alignment }),
            {} as Record<string, number>,
          ),
          metadata: {
            action: dto.type,
            targetType: finalResult.type,
            events: finalResult.events?.map(e => e.type) ?? [],
          },
        });
        await this.turnRepo.save(turnEntity);

        // Update debate turn counter
        await this.debateRepo.update(id, { current_turn: turnNumber });

        // Update agent states in DB
        const updatedAgents = finalResult.agents ?? (finalResult.agent ? [finalResult.agent] : []);
        for (const agent of updatedAgents) {
          await this.agentRepo.update(
            { debate_id: id, name: agent.name },
            {
              tension: agent.tension,
              alignment: agent.alignment,
              trust: agent.trust,
              role: agent.mode === 'ally' ? 'ally' as const : 'opponent' as const,
              is_defeated: agent.mode === 'ally',
              state_snapshot: { ...agent },
            },
          );
        }

        // Handle debate end
        let ended = false;
        let debateResult = null;
        if (finalResult.type === 'ended') {
          debateResult = await this.endDebate(id, userId);
          ended = true;
        }

        yield {
          type: 'done',
          result: {
            ...this.mapTurnResult(finalResult),
            ended,
            result: debateResult,
          },
        };
      } else {
        yield chunk;
      }
    }
  }

  // ── Get Debate Result ────────────────────────────────────────────

  async getResult(id: string) {
    // Check active debates first
    const active = this.activeDebates.get(id);
    if (active) {
      throw new BadRequestException('Debate is still active');
    }

    const debate = await this.debateRepo.findOne({
      where: { id },
      relations: ['agents', 'turns'],
    });
    if (!debate) {
      throw new NotFoundException('Debate not found');
    }

    if (debate.status !== 'finished') {
      throw new BadRequestException('Debate has not finished yet');
    }

    const score = await this.scoreRepo.findOne({
      where: { debate_id: id },
    });

    return {
      id: debate.id,
      topic: debate.topic,
      mode: debate.mode,
      status: debate.status,
      finishedAt: debate.finished_at,
      result: debate.result,
      score: score ? {
        logic: score.logic_score,
        defense: score.defense_score,
        consistency: score.consistency_score,
        total: score.total_score,
        xp: score.xp_gained,
        badges: score.badges,
        insights: score.insights,
      } : null,
    };
  }

  // ── Get History ──────────────────────────────────────────────────

  async getHistory(userId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;

    const [debates, total] = await this.debateRepo.findAndCount({
      where: { user_id: userId },
      order: { started_at: 'DESC' },
      skip,
      take: Math.min(limit, 50),
      relations: ['agents'],
    });

    const debateIds = debates.map(d => d.id);
    const scores = debateIds.length > 0
      ? await this.scoreRepo.find({ where: { debate_id: In(debateIds) } })
      : [];

    const scoreMap = new Map(scores.map(s => [s.debate_id, s]));

    return {
      debates: debates.map(d => {
        const s = scoreMap.get(d.id);
        return {
          id: d.id,
          topic: d.topic,
          mode: d.mode,
          status: d.status,
          currentTurn: d.current_turn,
          maxTurns: d.max_turns,
          startedAt: d.started_at,
          finishedAt: d.finished_at,
          agents: d.agents.map(a => ({
            id: a.id,
            name: a.name,
            mode: a.role,
            alignment: a.alignment,
          })),
          score: s ? {
            logic: s.logic_score,
            defense: s.defense_score,
            consistency: s.consistency_score,
            total: s.total_score,
            xp: s.xp_gained,
            badges: s.badges,
            insights: s.insights,
          } : null,
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ── Get Public History (Guest) ────────────────────────────────────

  async getPublicHistory(deviceId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;

    const [debates, total] = await this.debateRepo.findAndCount({
      where: { device_id: deviceId },
      order: { started_at: 'DESC' },
      skip,
      take: Math.min(limit, 50),
      relations: ['agents'],
    });

    const debateIds = debates.map(d => d.id);
    const scores = debateIds.length > 0
      ? await this.scoreRepo.find({ where: { debate_id: In(debateIds) } })
      : [];

    const scoreMap = new Map(scores.map(s => [s.debate_id, s]));

    return {
      debates: debates.map(d => {
        const s = scoreMap.get(d.id);
        return {
          id: d.id,
          topic: d.topic,
          mode: d.mode,
          status: d.status,
          currentTurn: d.current_turn,
          maxTurns: d.max_turns,
          startedAt: d.started_at,
          finishedAt: d.finished_at,
          agents: d.agents.map(a => ({
            id: a.id,
            name: a.name,
            mode: a.role,
            alignment: a.alignment,
          })),
          score: s ? {
            logic: s.logic_score,
            defense: s.defense_score,
            consistency: s.consistency_score,
            total: s.total_score,
            xp: s.xp_gained,
            badges: s.badges,
            insights: s.insights,
          } : null,
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ── Get Leaderboard ──────────────────────────────────────────────

  async getLeaderboard(limit = 10) {
    const scores = await this.scoreRepo.find({
      order: { total_score: 'DESC' },
      take: Math.min(limit, 50),
      relations: ['user'],
    });

    return {
      leaderboard: scores.map((s, index) => ({
        rank: index + 1,
        userId: s.user_id,
        displayName: 'Anonymous',
        debateId: s.debate_id,
        totalScore: s.total_score,
        logic: s.logic_score,
        defense: s.defense_score,
        consistency: s.consistency_score,
        xp: s.xp_gained,
        badges: s.badges,
        createdAt: s.created_at,
      })),
    };
  }

  // ── End Debate (internal) ────────────────────────────────────────

  async endDebate(id: string, userId: string) {
    const active = this.activeDebates.get(id);
    if (!active) {
      throw new NotFoundException('Active debate not found');
    }

    const agents = active.engine.getAgents();
    const user = active.engine.getUserState();
    const session = active.engine.getSessionState();
    const turnHistory = active.engine.getTurnHistory();

    // Build engine-type Debate for scoring
    const engineDebate = {
      id,
      idea: active.topic,
      mode: active.mode,
      agents,
      user: user ?? {
        hr: 80,
        hrState: 'normal' as const,
        lastInputAt: Date.now(),
        lastArgumentStrength: 'none' as const,
      },
      session: session ?? {
        turn: 0,
        activeAgent: null,
        phase: 'end' as const,
        autoAttackCount: 0,
        userImmunityUntil: 0,
      },
      turns: turnHistory,
      status: 'ended' as const,
      createdAt: active.createdAt,
    };

    // Calculate final score
    const fullScore = calculateFinalScore(
      engineDebate,
      active.turnScores,
      active.survivedAutoAttacks,
      active.counteredLastStand,
      active.wasLosing,
    );

    // Calculate debate result with insights
    const debateResult = calculateDebateResult(engineDebate, fullScore, agents);

    // ── Save complete turn history to DB ──
    // Get all messages from engine (user + agent messages in order)
    const allMessages = active.engine.getMessages();
    const existingTurns = await this.turnRepo.find({ where: { debate_id: id } });
    if (existingTurns.length > 0) {
      await this.turnRepo.remove(existingTurns);
    }
    const agentsMap = new Map(agents.map(a => [a.name, a.id]));
    // Use DB agent UUIDs (stored at startDebate time) instead of engine IDs (random strings)
    const agentDbIds = active.agentDbIds ?? new Map<string, string>();
    const alignmentSnap = agents.reduce(
      (acc, a) => ({ ...acc, [a.name]: a.alignment }),
      {} as Record<string, number>,
    );
    const turnEntities = allMessages
      .filter(m => m.role === 'user' || m.role === 'agent')
      .map((msg, i) => {
        const agentId = msg.role === 'agent' ? (agentDbIds.get(msg.name || '') ?? null) : null;
        return this.turnRepo.create({
          debate_id: id,
          agent_id: agentId,
          turn_number: i + 1,
          content: msg.message,
          turn_type: msg.role === 'user' ? 'user' : 'agent',
          tension_before: 80,
          tension_after: 80,
          alignment_snapshot: alignmentSnap,
          metadata: null,
        });
      });
    if (turnEntities.length > 0) {
      await this.turnRepo.save(turnEntities);
    }

    // Save score to DB
    const scoreEntity = this.scoreRepo.create({
      debate_id: id,
      user_id: userId,
      logic_score: fullScore.logic,
      defense_score: fullScore.defense,
      consistency_score: fullScore.consistency,
      total_score: fullScore.total,
      xp_gained: fullScore.xpEarned,
      badges: fullScore.bonuses.map(b => ({
        type: b.type,
        description: b.description,
        points: b.points,
      })),
      insights: debateResult.insights as Record<string, unknown>,
    });
    await this.scoreRepo.save(scoreEntity);

    // ── Update user stats ─────────────────────────────────────
    if (userId && userId !== 'anonymous') {
      const isWin = ['S', 'A', 'B'].includes(fullScore.grade);
      await this.userRepo.increment({ id: userId }, 'xp', fullScore.xpEarned);
      await this.userRepo.increment({ id: userId }, 'debates_completed', 1);
      if (isWin) {
        await this.userRepo.increment({ id: userId }, 'wins', 1);
      }

      // Recalculate level based on new XP
      const updatedUser = await this.userRepo.findOne({ where: { id: userId } });
      if (updatedUser) {
        const levelInfo = calculateLevel(updatedUser.xp);
        if (updatedUser.level !== levelInfo.level) {
          updatedUser.level = levelInfo.level;
          await this.userRepo.save(updatedUser);
        }
      }
    }

    // Update debate status
    await this.debateRepo.update(id, {
      status: 'finished',
      finished_at: new Date(),
      result: {
        scores: debateResult.scores,
        highlights: debateResult.highlights.map(h => ({
          id: h.id,
          role: h.role,
          message: h.message,
          type: h.type,
          strength: h.strength,
          clash: h.clash,
        })),
        grade: fullScore.grade,
        bonus: fullScore.bonus,
        bonuses: fullScore.bonuses,
      },
    });

    // Remove from active debates
    this.activeDebates.delete(id);

    return {
      scores: debateResult.scores,
      grade: fullScore.grade,
      total: fullScore.total,
      xpEarned: fullScore.xpEarned,
      bonuses: fullScore.bonuses,
      insights: debateResult.insights,
      highlights: debateResult.highlights.map(h => ({
        role: h.role,
        message: h.message,
        type: h.type,
        strength: h.strength,
        clash: h.clash,
      })),
    };
  }

  // ── Room Awareness ───────────────────────────────────────────────

  async getRoomContext(debateId: string) {
    const active = this.activeDebates.get(debateId);
    if (!active) return null;

    const engine = active.engine as any;
    return {
      socialGraph: engine.socialGraph ?? [],
      roomEvents: engine.roomEvents ?? [],
      selfDiscussionTurns: engine.selfDiscussionTurns ?? 0,
    };
  }

  async getSocialGraph(debateId: string) {
    const relations = await this.roomRelationRepo.find({
      where: { debate_id: debateId },
    });
    return relations.map(r => ({
      source: r.source_agent_id,
      target: r.target_agent_id ?? 'user',
      type: r.relation_type,
      strength: r.strength,
    }));
  }

  async persistRoomEvent(
    debateId: string,
    eventType: string,
    sourceAgentId: string | null,
    targetAgentId: string | null,
    metadata?: Record<string, unknown>,
  ) {
    const active = this.activeDebates.get(debateId);
    const turn = active?.engine?.getSessionState?.()?.turn ?? 0;

    const event = this.roomEventRepo.create({
      debate_id: debateId,
      turn,
      event_type: eventType as any,
      source_agent_id: sourceAgentId,
      target_agent_id: targetAgentId,
      metadata: metadata ?? null,
    });
    return this.roomEventRepo.save(event);
  }

  // ── Get User Stats ────────────────────────────────────────────

  async getStats(userId: string) {
    // Guest users have device_id format (dev_xxx) — no User row in table
    const isGuest = userId.startsWith('dev_');

    let user = null;
    if (!isGuest) {
      user = await this.userRepo.findOne({ where: { id: userId } });
    }
    // For guests, user will be null — stats derived entirely from scores

    // Aggregate from scores table
    const scoreStats = await this.scoreRepo
      .createQueryBuilder('s')
      .select('COUNT(*)', 'totalDebates')
      .addSelect('COALESCE(AVG(s.total_score), 0)', 'avgScore')
      .addSelect('COALESCE(MAX(s.total_score), 0)', 'bestScore')
      .addSelect('COALESCE(SUM(s.xp_gained), 0)', 'totalXPGained')
      .where('s.user_id = :userId', { userId })
      .getRawOne();

    const totalDebates = parseInt(scoreStats.totalDebates, 10) || 0;
    const wins = user?.wins || 0;
    const losses = totalDebates - wins;
    const winRate = totalDebates > 0 ? Math.round((wins / totalDebates) * 100) : 0;

    // Calculate level info
    const levelInfo = calculateLevel(user?.xp || 0);

    // Get recent 5 grades from debate results
    const recentDebates = await this.debateRepo.find({
      where: { user_id: userId, status: 'finished' },
      order: { finished_at: 'DESC' },
      take: 5,
    });
    const recentGrades = recentDebates
      .map(d => d.result?.grade)
      .filter(Boolean);

    return {
      totalDebates,
      wins,
      losses: Math.max(0, losses),
      draws: 0,
      winRate,
      avgScore: Math.round(parseFloat(scoreStats.avgScore) || 0),
      bestScore: parseInt(scoreStats.bestScore, 10) || 0,
      totalXP: user?.xp || 0,
      level: user?.level || 1,
      currentLevelXP: levelInfo.currentXP,
      nextLevelXP: levelInfo.nextLevelXP,
      levelProgress: levelInfo.progress,
      recentGrades,
    };
  }

  // ── Private Helpers ──────────────────────────────────────────────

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

  private mapModeToEntity(mode: DebateMode): '1v1' | '1v2' | '2v2' {
    return mode === 'multi' ? '1v2' : mode === 'ally' ? '2v2' : '1v1';
  }

  private mapTurnResult(result: TurnResult) {
    return {
      type: result.type,
      agent: result.agent ? {
        id: result.agent.id,
        name: result.agent.name,
        tension: result.agent.tension,
        alignment: result.agent.alignment,
        trust: result.agent.trust,
        mode: result.agent.mode,
      } : null,
      agents: (result.agents ?? []).map(a => ({
        id: a.id,
        name: a.name,
        tension: a.tension,
        alignment: a.alignment,
        trust: a.trust,
        mode: a.mode,
      })),
      user: result.user,
      session: result.session,
      message: result.message ?? null,
      events: (result.events ?? []).map(e => {
        const mapped: Record<string, unknown> = { type: e.type };
        if ('data' in e) mapped.data = e.data;
        if ('agentId' in e) mapped.agentId = e.agentId;
        if ('old' in e) mapped.old = e.old;
        if ('new' in e) mapped.new = e.new;
        return mapped;
      }),
    };
  }
}
