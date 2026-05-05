import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Debate } from '../entities/debate.entity';
import { Agent } from '../entities/agent.entity';
import { Turn } from '../entities/turn.entity';
import { Score } from '../entities/score.entity';
import { AuditLogService } from './audit-log.service';

@Injectable()
export class DebateAdminService {
  private readonly logger = new Logger('AdminDebate');

  constructor(
    @InjectRepository(Debate)
    private readonly debateRepo: Repository<Debate>,
    @InjectRepository(Agent)
    private readonly agentRepo: Repository<Agent>,
    @InjectRepository(Turn)
    private readonly turnRepo: Repository<Turn>,
    @InjectRepository(Score)
    private readonly scoreRepo: Repository<Score>,
    private readonly auditLog: AuditLogService,
  ) {}

  async listDebates(opts: { page?: number; limit?: number; status?: string; mode?: string; userId?: string }) {
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = this.debateRepo.createQueryBuilder('d')
      .orderBy('d.started_at', 'DESC')
      .skip(skip)
      .take(limit);

    if (opts.status) qb.andWhere('d.status = :status', { status: opts.status });
    if (opts.mode) qb.andWhere('d.mode = :mode', { mode: opts.mode });
    if (opts.userId) qb.andWhere('d.user_id = :userId', { userId: opts.userId });

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getDebateDetail(id: string) {
    const debate = await this.debateRepo.findOne({ where: { id } });
    if (!debate) throw new NotFoundException(`Debate not found: ${id}`);

    const [agents, turns, scores, turnCount] = await Promise.all([
      this.agentRepo.find({ where: { debate_id: id } }),
      this.turnRepo.find({ where: { debate_id: id }, order: { turn_number: 'ASC' } as any }),
      this.scoreRepo.find({ where: { debate_id: id } }),
      this.turnRepo.count({ where: { debate_id: id } }),
    ]);

    return { debate, agents, turns, scores, turnCount };
  }

  async forceEndDebate(adminId: string, id: string) {
    const debate = await this.debateRepo.findOne({ where: { id } });
    if (!debate) throw new NotFoundException(`Debate not found: ${id}`);
    if (debate.status !== 'active' && debate.status !== 'waiting') {
      return { id, status: debate.status, message: 'Debate already ended' };
    }

    await this.debateRepo.update(id, { status: 'finished', finished_at: new Date() } as any);

    await this.auditLog.log({
      adminId,
      action: 'debate.force_end',
      targetType: 'debate',
      targetId: id,
    });

    return { id, status: 'finished' };
  }

  async deleteDebate(adminId: string, id: string) {
    const debate = await this.debateRepo.findOne({ where: { id } });
    if (!debate) throw new NotFoundException(`Debate not found: ${id}`);

    // Cascade delete turns, agents, scores
    await this.turnRepo.delete({ debate_id: id });
    await this.agentRepo.delete({ debate_id: id });
    await this.scoreRepo.delete({ debate_id: id });
    await this.debateRepo.delete(id);

    await this.auditLog.log({
      adminId,
      action: 'debate.delete',
      targetType: 'debate',
      targetId: id,
    });

    return { id, deleted: true };
  }

  async moderateTurn(adminId: string, turnId: string) {
    const turn = await this.turnRepo.findOne({ where: { id: turnId } });
    if (!turn) throw new NotFoundException(`Turn not found: ${turnId}`);

    await this.turnRepo.update(turnId, { content: '[Moderated]', metadata: { ...(turn.metadata as any || {}), moderated: true, moderatedAt: new Date().toISOString() } } as any);

    await this.auditLog.log({
      adminId,
      action: 'debate.moderate',
      targetType: 'debate',
      targetId: turn.debate_id,
      metadata: { turnId, turnNumber: turn.turn_number },
    });

    return { turnId, moderated: true };
  }

  async exportDebate(id: string) {
    const detail = await this.getDebateDetail(id);
    return detail;
  }
}
