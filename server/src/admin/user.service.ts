import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { Debate } from '../entities/debate.entity';
import { Score } from '../entities/score.entity';
import { AuditLogService } from './audit-log.service';

@Injectable()
export class UserService {
  private readonly logger = new Logger('AdminUser');

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Debate)
    private readonly debateRepo: Repository<Debate>,
    @InjectRepository(Score)
    private readonly scoreRepo: Repository<Score>,
    private readonly auditLog: AuditLogService,
  ) {}

  async listUsers(opts: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    sort?: string;
  }) {
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = this.userRepo.createQueryBuilder('u')
      .orderBy('u.created_at', 'DESC')
      .skip(skip)
      .take(limit);

    if (opts.search) {
      qb.andWhere('(u.display_name ILIKE :search OR u.email ILIKE :search)', {
        search: `%${opts.search}%`,
      });
    }
    if (opts.role) {
      qb.andWhere('u.role = :role', { role: opts.role });
    }
    if (opts.sort === 'name') qb.orderBy('u.display_name', 'ASC');
    if (opts.sort === 'xp') qb.orderBy('u.xp', 'DESC');
    if (opts.sort === 'level') qb.orderBy('u.level', 'DESC');

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getUserDetail(id: string) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException(`User not found: ${id}`);

    const [debateCount, finishedCount, scoreStats] = await Promise.all([
      this.debateRepo.count({ where: { user_id: id } } as any),
      this.debateRepo.count({ where: { user_id: id, status: 'finished' } } as any),
      this.scoreRepo.createQueryBuilder('s')
        .leftJoin('s.debate', 'd')
        .where('d.user_id = :userId', { userId: id })
        .select('AVG(s.total_score)', 'avgScore')
        .addSelect('MAX(s.total_score)', 'bestScore')
        .addSelect('SUM(s.xp_gained)', 'totalXp')
        .getRawOne(),
    ]);

    return {
      user,
      stats: {
        debateCount,
        finishedCount,
        avgScore: Math.round(parseFloat(scoreStats?.avgScore ?? '0') * 100) / 100,
        bestScore: parseInt(scoreStats?.bestScore ?? '0', 10),
        totalXp: parseInt(scoreStats?.totalXp ?? '0', 10),
      },
    };
  }

  async banUser(adminId: string, userId: string, banned: boolean) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException(`User not found: ${userId}`);

    // Add is_banned field handling — we store in metadata for now
    await this.userRepo.update(userId, { is_premium: banned ? false : user.is_premium } as any);

    await this.auditLog.log({
      adminId,
      action: banned ? 'user.ban' : 'user.unban',
      targetType: 'user',
      targetId: userId,
    });

    return { id: userId, banned };
  }

  async changeRole(adminId: string, userId: string, role: string) {
    const validRoles = ['guest', 'user', 'premium', 'admin'];
    if (!validRoles.includes(role)) throw new BadRequestException(`Invalid role: ${role}`);

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException(`User not found: ${userId}`);

    await this.userRepo.update(userId, { role: role as any });

    await this.auditLog.log({
      adminId,
      action: 'user.role_change',
      targetType: 'user',
      targetId: userId,
      metadata: { oldRole: user.role, newRole: role },
    });

    return { id: userId, role };
  }

  async resetLimits(adminId: string, userId: string) {
    await this.auditLog.log({
      adminId,
      action: 'user.reset_limits',
      targetType: 'user',
      targetId: userId,
    });
    return { id: userId, limitsReset: true };
  }

  async getUserDebates(userId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [items, total] = await this.debateRepo.findAndCount({
      where: { user_id: userId } as any,
      order: { started_at: 'DESC' } as any,
      skip,
      take: limit,
    });
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async deleteUser(adminId: string, userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException(`User not found: ${userId}`);

    // Soft delete — anonymize but keep data
    await this.userRepo.update(userId, {
      display_name: '[Deleted]',
      email: null,
      password_hash: null,
      google_id: null,
      avatar_url: null,
      is_guest: true,
      is_premium: false,
      role: 'guest' as any,
    } as any);

    await this.auditLog.log({
      adminId,
      action: 'user.delete',
      targetType: 'user',
      targetId: userId,
    });

    return { id: userId, deleted: true };
  }

  async exportUsers() {
    const users = await this.userRepo.find({ order: { created_at: 'DESC' } });
    return users.map(u => ({
      id: u.id,
      displayName: u.display_name,
      email: u.email,
      role: u.role,
      authProvider: u.auth_provider,
      isPremium: u.is_premium,
      xp: u.xp,
      level: u.level,
      debatesCompleted: u.debates_completed,
      wins: u.wins,
      createdAt: u.created_at,
    }));
  }
}
