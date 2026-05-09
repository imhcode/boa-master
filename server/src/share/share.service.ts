import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SharedSession, SessionType } from '../entities/shared-session.entity';
import { Debate } from '../entities/debate.entity';
import { Agent } from '../entities/agent.entity';
import { Turn } from '../entities/turn.entity';
import { Score } from '../entities/score.entity';
import { randomBytes } from 'crypto';

@Injectable()
export class ShareService {
  constructor(
    @InjectRepository(SharedSession)
    private readonly sharedSessionRepo: Repository<SharedSession>,
    @InjectRepository(Debate)
    private readonly debateRepo: Repository<Debate>,
    @InjectRepository(Agent)
    private readonly agentRepo: Repository<Agent>,
    @InjectRepository(Turn)
    private readonly turnRepo: Repository<Turn>,
    @InjectRepository(Score)
    private readonly scoreRepo: Repository<Score>,
  ) {}

  /**
   * Generate a share token for a brainstorm or debate session.
   * Idempotent: returns existing token if one already exists for this session.
   */
  async generateToken(sessionType: SessionType, sessionId: string): Promise<{ token: string; shareUrl: string }> {
    // Check for existing token
    const existing = await this.sharedSessionRepo.findOne({
      where: { session_type: sessionType, session_id: sessionId },
    });

    if (existing) {
      // Refresh expiry
      existing.expires_at = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await this.sharedSessionRepo.save(existing);
      return {
        token: existing.token,
        shareUrl: this.buildShareUrl(existing.token),
      };
    }

    // Validate session exists
    const debate = await this.debateRepo.findOne({ where: { id: sessionId } });
    if (!debate) {
      throw new NotFoundException('Session not found');
    }

    // Validate session type matches
    if (sessionType === 'brainstorm' && debate.mode !== 'brainstorm') {
      throw new NotFoundException('Session is not a brainstorm');
    }
    if (sessionType === 'debate' && debate.mode === 'brainstorm') {
      throw new NotFoundException('Session is not a debate');
    }

    // Generate 8-char alphanumeric token
    const token = randomBytes(5).toString('hex').slice(0, 8);

    const shared = this.sharedSessionRepo.create({
      token,
      session_type: sessionType,
      session_id: sessionId,
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    await this.sharedSessionRepo.save(shared);

    return {
      token: shared.token,
      shareUrl: this.buildShareUrl(shared.token),
    };
  }

  /**
   * Resolve a share token — validate and increment view count.
   */
  async resolveToken(token: string, viewOnly = false): Promise<SharedSession> {
    const shared = await this.sharedSessionRepo.findOne({
      where: { token },
    });

    if (!shared) {
      throw new NotFoundException('Share link not found');
    }

    if (new Date() > shared.expires_at) {
      throw new NotFoundException('Share link has expired');
    }

    shared.view_count += 1;
    await this.sharedSessionRepo.save(shared);

    return shared;
  }

  /**
   * Load brainstorm session data for landing page.
   */
  async getBrainstormData(sessionId: string) {
    const debate = await this.debateRepo.findOne({ where: { id: sessionId } });
    if (!debate) throw new NotFoundException('Brainstorm not found');

    const agents = await this.agentRepo.find({ where: { debate_id: sessionId } });
    const turns = await this.turnRepo.find({
      where: { debate_id: sessionId },
      order: { created_at: 'ASC' },
    });

    const result = debate.result as Record<string, unknown> | null;
    const output = result?.output ?? null;
    const revisions = result?.revisions ?? [];

    return {
      id: debate.id,
      idea: debate.topic,
      focus: (result?.focus as string) ?? null,
      language: 'id' as const,
      agents: agents.map(a => ({
        name: a.name,
        role: a.role,
      })),
      turns: turns
        .filter(t => t.content && t.content.trim())
        .map(t => ({
          role: t.turn_type === 'brainstorm_user' ? 'user'
            : t.turn_type === 'brainstorm_agent' ? 'agent'
            : t.turn_type === 'synthesis' ? 'synthesis'
            : 'system',
          agentName: t.agent_id ? agents.find(a => a.id === t.agent_id)?.name : undefined,
          content: t.content,
        })),
      output,
      revisions,
      turnCount: debate.current_turn,
      maxTurns: debate.max_turns,
      createdAt: debate.started_at,
      finishedAt: debate.finished_at,
    };
  }

  /**
   * Load debate session data for landing page.
   */
  async getDebateData(sessionId: string) {
    const debate = await this.debateRepo.findOne({ where: { id: sessionId } });
    if (!debate) throw new NotFoundException('Debate not found');

    const agents = await this.agentRepo.find({ where: { debate_id: sessionId } });
    const turns = await this.turnRepo.find({
      where: { debate_id: sessionId },
      order: { created_at: 'ASC' },
    });
    const score = await this.scoreRepo.findOne({ where: { debate_id: sessionId } });

    const result = debate.result as Record<string, unknown> | null;

    return {
      id: debate.id,
      topic: debate.topic,
      mode: debate.mode,
      agents: agents.map(a => ({
        name: a.name,
        role: a.role,
        tension: a.tension,
        alignment: a.alignment,
        trust: a.trust,
      })),
      turns: turns
        .filter(t => t.content && t.content.trim())
        .map(t => ({
          role: t.turn_type === 'user' ? 'user' : 'agent',
          agentName: t.agent_id ? agents.find(a => a.id === t.agent_id)?.name : undefined,
          content: t.content,
          strength: t.metadata?.strength as string | undefined,
          clash: t.metadata?.clash as boolean | undefined,
        })),
      turnCount: debate.current_turn,
      result,
      score: score ? {
        logic: score.logic_score,
        defense: score.defense_score,
        consistency: score.consistency_score,
        total: score.total_score,
        xp: score.xp_gained,
        badges: score.badges,
        insights: score.insights,
      } : null,
      createdAt: debate.started_at,
      finishedAt: debate.finished_at,
    };
  }

  private buildShareUrl(token: string): string {
    const baseUrl = process.env.SHARE_BASE_URL || 'https://localhost:3000';
    return `${baseUrl}/share/${token}`;
  }
}
