import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
} from 'typeorm';
import { User } from '../entities/user.entity';

export type NotificationType =
  | 'user.banned'
  | 'user.reported'
  | 'user.role_changed'
  | 'debate.force_ended'
  | 'debate.deleted'
  | 'brainstorm.force_ended'
  | 'config.updated'
  | 'feature.toggled'
  | 'system.maintenance'
  | 'report.resolved';

export type NotificationPriority = 'low' | 'medium' | 'high' | 'critical';

@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  type: NotificationType;

  @Column({ type: 'varchar', length: 50, nullable: true })
  target_type: string;

  @Column({ type: 'uuid', nullable: true })
  target_id: string;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  priority: NotificationPriority;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown>;

  @Column({ type: 'boolean', default: false })
  read: boolean;

  @Column({ type: 'uuid', nullable: true })
  recipient_id: string; // null = broadcast to all admins

  @ManyToOne(() => User, { nullable: true })
  recipient: User;

  @CreateDateColumn()
  created_at: Date;
}
