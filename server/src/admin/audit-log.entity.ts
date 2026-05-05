import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../entities/user.entity';

export type AuditAction =
  | 'user.ban'
  | 'user.unban'
  | 'user.role_change'
  | 'user.delete'
  | 'user.reset_limits'
  | 'debate.force_end'
  | 'debate.delete'
  | 'debate.moderate'
  | 'brainstorm.force_end'
  | 'persona.create'
  | 'persona.update'
  | 'persona.delete'
  | 'persona.toggle'
  | 'config.update'
  | 'feature.toggle'
  | 'report.dismiss'
  | 'report.warn'
  | 'report.ban'
  | 'admin.login'
  | 'admin.seed';

export type AuditTargetType = 'user' | 'debate' | 'brainstorm' | 'persona' | 'config' | 'report';

@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  admin_id: string;

  @Column({ type: 'varchar', length: 100 })
  action: AuditAction;

  @Column({ type: 'varchar', length: 50, nullable: true })
  target_type: AuditTargetType | null;

  @Column({ type: 'uuid', nullable: true })
  target_id: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip_address: string | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'admin_id' })
  admin: User;
}
