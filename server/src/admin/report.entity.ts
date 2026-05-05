import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../entities/user.entity';

export type ReportReason = 'toxic' | 'spam' | 'harassment' | 'inappropriate' | 'other';
export type ReportStatus = 'pending' | 'dismissed' | 'warned' | 'banned';

@Entity('reports')
export class Report {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  reporter_id: string;

  @Column({ type: 'varchar', length: 50 })
  target_type: string; // 'turn' | 'debate' | 'user'

  @Column({ type: 'uuid' })
  target_id: string;

  @Column({
    type: 'enum',
    enum: ['toxic', 'spam', 'harassment', 'inappropriate', 'other'],
  })
  reason: ReportReason;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: ['pending', 'dismissed', 'warned', 'banned'],
    default: 'pending',
  })
  status: ReportStatus;

  @Column({ type: 'uuid', nullable: true, name: 'reviewed_by' })
  reviewed_by: string | null;

  @Column({ type: 'text', nullable: true, name: 'admin_notes' })
  admin_notes: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'reviewed_at' })
  reviewed_at: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reporter_id' })
  reporter: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User | null;
}
