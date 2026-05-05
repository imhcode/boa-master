import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification, NotificationType, NotificationPriority } from './notification.entity';

export interface CreateNotificationDto {
  type: NotificationType;
  targetType?: string;
  targetId?: string;
  title: string;
  message?: string;
  priority?: NotificationPriority;
  metadata?: Record<string, unknown>;
  recipientId?: string;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger('NotificationService');
  private listeners: Array<(notification: Notification) => void> = [];

  constructor(
    @InjectRepository(Notification)
    private readonly notifRepo: Repository<Notification>,
  ) {}

  /**
   * Register a listener for real-time push (WebSocket).
   */
  onNotification(listener: (notification: Notification) => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /**
   * Create a notification and push to listeners.
   */
  async create(dto: CreateNotificationDto): Promise<Notification> {
    const notif = this.notifRepo.create({
      type: dto.type,
      target_type: dto.targetType,
      target_id: dto.targetId,
      title: dto.title,
      message: dto.message,
      priority: dto.priority ?? 'medium',
      metadata: dto.metadata,
      recipient_id: dto.recipientId,
    });

    const saved = await this.notifRepo.save(notif);

    // Push to WebSocket listeners
    this.listeners.forEach((fn) => fn(saved));

    return saved;
  }

  /**
   * List notifications with filters and pagination.
   */
  async findFiltered(opts: {
    page?: number;
    limit?: number;
    type?: NotificationType;
    priority?: NotificationPriority;
    read?: boolean;
    recipientId?: string;
  }) {
    const page = opts.page ?? 1;
    const limit = opts.limit ?? 20;
    const qb = this.notifRepo.createQueryBuilder('n');

    if (opts.type) qb.andWhere('n.type = :type', { type: opts.type });
    if (opts.priority) qb.andWhere('n.priority = :priority', { priority: opts.priority });
    if (opts.read !== undefined) qb.andWhere('n.read = :read', { read: opts.read });
    if (opts.recipientId) {
      qb.andWhere('(n.recipient_id = :rid OR n.recipient_id IS NULL)', { rid: opts.recipientId });
    } else {
      // Default: show broadcast + own
      qb.andWhere('n.recipient_id IS NULL');
    }

    qb.orderBy('n.created_at', 'DESC');
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /**
   * Get unread count for admin dashboard badge.
   */
  async getUnreadCount(recipientId?: string): Promise<number> {
    const qb = this.notifRepo.createQueryBuilder('n').where('n.read = false');
    if (recipientId) {
      qb.andWhere('(n.recipient_id = :rid OR n.recipient_id IS NULL)', { rid: recipientId });
    } else {
      qb.andWhere('n.recipient_id IS NULL');
    }
    return qb.getCount();
  }

  /**
   * Mark single notification as read.
   */
  async markRead(id: string): Promise<boolean> {
    const result = await this.notifRepo.update(id, { read: true });
    return (result.affected ?? 0) > 0;
  }

  /**
   * Mark all notifications as read.
   */
  async markAllRead(recipientId?: string): Promise<number> {
    const qb = this.notifRepo.createQueryBuilder().update(Notification).set({ read: true });
    if (recipientId) {
      qb.where('(recipient_id = :rid OR recipient_id IS NULL)', { rid: recipientId });
    } else {
      qb.where('recipient_id IS NULL');
    }
    const result = await qb.execute();
    return result.affected ?? 0;
  }

  /**
   * Delete old notifications (cleanup job).
   */
  async deleteOlderThan(days: number): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const result = await this.notifRepo
      .createQueryBuilder()
      .delete()
      .where('created_at < :cutoff', { cutoff })
      .execute();
    return result.affected ?? 0;
  }
}
