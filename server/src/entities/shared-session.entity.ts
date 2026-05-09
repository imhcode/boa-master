import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type SessionType = 'brainstorm' | 'debate';

@Entity('shared_sessions')
@Index(['token'], { unique: true })
export class SharedSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 16, unique: true })
  token: string;

  @Column({ type: 'enum', enum: ['brainstorm', 'debate'] })
  session_type: SessionType;

  @Column({ type: 'uuid' })
  session_id: string;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @Column({ type: 'int', default: 0 })
  view_count: number;

  @Column({ type: 'timestamp', default: () => "NOW() + INTERVAL '30 days'" })
  expires_at: Date;
}
