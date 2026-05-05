import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog, AuditAction, AuditTargetType } from './audit-log.entity';

export interface CreateAuditLogInput {
  adminId: string;
  action: AuditAction;
  targetType?: AuditTargetType | null;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger('AuditLog');

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  /**
   * Create an audit log entry. Non-blocking — logs error but never throws.
   */
  async log(input: CreateAuditLogInput): Promise<void> {
    try {
      const entry = this.auditRepo.create({
        admin_id: input.adminId,
        action: input.action,
        target_type: input.targetType ?? null,
        target_id: input.targetId ?? null,
        metadata: input.metadata ?? null,
        ip_address: input.ipAddress ?? null,
      });
      await this.auditRepo.save(entry);
    } catch (err) {
      // Audit log failure should never break the request
      this.logger.error(`Failed to write audit log: ${err}`);
    }
  }

  /**
   * Get audit logs with pagination and filters.
   */
  async getLogs(opts: {
    page?: number;
    limit?: number;
    adminId?: string;
    action?: AuditAction;
    targetType?: AuditTargetType;
    targetId?: string;
  }) {
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = this.auditRepo
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.admin', 'admin')
      .orderBy('log.created_at', 'DESC')
      .skip(skip)
      .take(limit);

    if (opts.adminId) qb.andWhere('log.admin_id = :adminId', { adminId: opts.adminId });
    if (opts.action) qb.andWhere('log.action = :action', { action: opts.action });
    if (opts.targetType) qb.andWhere('log.target_type = :targetType', { targetType: opts.targetType });
    if (opts.targetId) qb.andWhere('log.target_id = :targetId', { targetId: opts.targetId });

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }
}
