import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemConfig } from './system-config.entity';
import { Report, ReportStatus, ReportReason } from './report.entity';
import { AuditLogService } from './audit-log.service';

// Default feature flags
const DEFAULT_FEATURES: Record<string, boolean> = {
  'debate.1v1': true,
  'debate.ally': true,
  'debate.multi': true,
  'debate.brainstorm': true,
  'debate.quick_match': true,
  'leaderboard': true,
  'maintenance': false,
};

@Injectable()
export class ConfigService {
  private readonly logger = new Logger('AdminConfig');

  constructor(
    @InjectRepository(SystemConfig)
    private readonly configRepo: Repository<SystemConfig>,
    @InjectRepository(Report)
    private readonly reportRepo: Repository<Report>,
    private readonly auditLog: AuditLogService,
  ) {}

  // ── Config CRUD ──

  async getAllConfig() {
    const configs = await this.configRepo.find();
    return configs.map(c => ({ key: c.key, value: c.value, description: c.description, updatedAt: c.updated_at }));
  }

  async getConfig(key: string) {
    const config = await this.configRepo.findOne({ where: { key } });
    if (!config) return null;
    return { key: config.key, value: config.value, description: config.description };
  }

  async setConfig(adminId: string, key: string, value: Record<string, unknown>, description?: string) {
    let config = await this.configRepo.findOne({ where: { key } });
    if (config) {
      config.value = value;
      if (description !== undefined) config.description = description;
      config.updated_by = adminId;
    } else {
      config = this.configRepo.create({ key, value, description: description ?? null, updated_by: adminId });
    }
    await this.configRepo.save(config);

    await this.auditLog.log({
      adminId,
      action: 'config.update',
      targetType: 'config',
      targetId: config.id,
      metadata: { key, value },
    });

    return { key, value };
  }

  async deleteConfig(adminId: string, key: string) {
    const config = await this.configRepo.findOne({ where: { key } });
    if (!config) throw new NotFoundException(`Config not found: ${key}`);
    await this.configRepo.remove(config);

    await this.auditLog.log({
      adminId,
      action: 'config.update',
      targetType: 'config',
      targetId: config.id,
      metadata: { key, deleted: true },
    });

    return { key, deleted: true };
  }

  // ── Feature Flags ──

  async getFeatureFlags() {
    const configs = await this.configRepo.find({ where: { key: 'feature_flags' } });
    const stored = configs[0]?.value ?? {};
    return { ...DEFAULT_FEATURES, ...stored };
  }

  async setFeatureFlag(adminId: string, key: string, enabled: boolean) {
    const flags = await this.getFeatureFlags();
    flags[key] = enabled;
    await this.setConfig(adminId, 'feature_flags', flags);

    await this.auditLog.log({
      adminId,
      action: 'feature.toggle',
      metadata: { key, enabled },
    });

    return { key, enabled };
  }

  // ── Rate Limit Config ──

  async getRateLimitConfig() {
    const config = await this.getConfig('rate_limits');
    return config?.value ?? {
      guest: { debates: 3, brainstorm: 2, messages: 100 },
      user: { debates: 5, brainstorm: 3, messages: 100 },
      premium: { debates: 'unlimited', brainstorm: 'unlimited', messages: 'unlimited' },
    };
  }

  // ── Maintenance Mode ──

  async isMaintenanceMode(): Promise<boolean> {
    const flags = await this.getFeatureFlags();
    return (flags['maintenance'] as boolean) ?? false;
  }

  // ── Reports ──

  async createReport(reporterId: string, targetType: string, targetId: string, reason: ReportReason, description?: string) {
    const report = this.reportRepo.create({
      reporter_id: reporterId,
      target_type: targetType,
      target_id: targetId,
      reason,
      description: description ?? null,
    });
    return this.reportRepo.save(report);
  }

  async listReports(opts: { page?: number; limit?: number; status?: ReportStatus; reason?: ReportReason }) {
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = this.reportRepo.createQueryBuilder('r')
      .leftJoinAndSelect('r.reporter', 'reporter')
      .orderBy('r.created_at', 'DESC')
      .skip(skip)
      .take(limit);

    if (opts.status) qb.andWhere('r.status = :status', { status: opts.status });
    if (opts.reason) qb.andWhere('r.reason = :reason', { reason: opts.reason });

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async reviewReport(adminId: string, reportId: string, status: ReportStatus, adminNotes?: string) {
    const report = await this.reportRepo.findOne({ where: { id: reportId } });
    if (!report) throw new NotFoundException(`Report not found: ${reportId}`);

    report.status = status;
    report.reviewed_by = adminId;
    report.admin_notes = adminNotes ?? null;
    report.reviewed_at = new Date();
    await this.reportRepo.save(report);

    await this.auditLog.log({
      adminId,
      action: status === 'dismissed' ? 'report.dismiss' : status === 'warned' ? 'report.warn' : 'report.ban',
      targetType: 'report',
      targetId: reportId,
      metadata: { reportStatus: status, targetType: report.target_type, targetId: report.target_id },
    });

    return { id: reportId, status };
  }
}
