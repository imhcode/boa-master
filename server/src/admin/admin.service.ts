import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { JwtService } from '@nestjs/jwt';
import { AuditLogService } from './audit-log.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AdminService {
  private readonly logger = new Logger('Admin');

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly auditLog: AuditLogService,
  ) {}

  /**
   * Login as admin. Only users with role='admin' can login here.
   */
  async loginAdmin(email: string, password: string) {
    const user = await this.userRepo.findOne({ where: { email } });
    if (!user || user.auth_provider !== 'email') {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await bcrypt.compare(password, user.password_hash ?? '');
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.role !== 'admin') {
      throw new UnauthorizedException('Admin access required');
    }

    const token = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    await this.auditLog.log({
      adminId: user.id,
      action: 'admin.login',
      targetType: 'user',
      targetId: user.id,
    });

    return {
      access_token: token,
      user: {
        id: user.id,
        displayName: user.display_name,
        email: user.email,
        role: user.role,
      },
    };
  }

  /**
   * Seed first admin user from CLI.
   * Usage: yarn seed:admin --email=admin@boa.app --password=secret
   */
  async seedAdmin(email: string, password: string, displayName: string): Promise<{ id: string; email: string }> {
    // Check if admin already exists — use raw query since TypeORM enum where can be tricky
    const existing = await this.userRepo
      .createQueryBuilder('user')
      .where('user.role = :role', { role: 'admin' })
      .getOne();

    if (existing) {
      this.logger.warn('Admin user already exists. Skipping seed.');
      return { id: existing.id, email: existing.email ?? '' };
    }

    const hash = await bcrypt.hash(password, 10);

    const admin = this.userRepo.create({
      email,
      password_hash: hash,
      display_name: displayName,
      auth_provider: 'email',
      is_guest: false,
      is_verified: true,
      is_premium: true,
      role: 'admin',
      xp: 0,
      level: 1,
    });

    const saved = await this.userRepo.save(admin);
    this.logger.log(`Admin user created: ${saved.email}`);

    await this.auditLog.log({
      adminId: saved.id,
      action: 'admin.seed',
      targetType: 'user',
      targetId: saved.id,
    });

    return { id: saved.id, email: saved.email ?? '' };
  }

  /**
   * Get admin dashboard overview.
   */
  async getDashboardOverview() {
    const debateRepo = this.userRepo.manager.getRepository('debates');

    const [totalUsers, totalDebates, totalBrainstorms, activeDebates] = await Promise.all([
      this.userRepo.count(),
      debateRepo.count(),
      debateRepo.count({ where: { mode: 'brainstorm' } } as any),
      debateRepo.count({ where: { status: 'active' } } as any),
    ]);

    return {
      totalUsers,
      totalDebates,
      totalBrainstorms,
      activeDebates,
      timestamp: new Date().toISOString(),
    };
  }
}
