import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  CreateDateColumn,
} from 'typeorm';
import { Agent } from './agent.entity';
import { Turn } from './turn.entity';

export type DebateMode = '1v1' | '1v2' | '2v2' | 'brainstorm';
export type DebateStatus = 'waiting' | 'active' | 'paused' | 'finished' | 'cancelled';

@Entity('debates')
export class Debate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  user_id: string | null;

  @Column({ type: 'enum', enum: ['1v1', '1v2', '2v2', 'brainstorm'], default: '1v1' })
  mode: DebateMode;

  @Column({ type: 'text' })
  topic: string;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'device_id' })
  device_id: string | null;

  @Column({
    type: 'enum',
    enum: ['waiting', 'active', 'paused', 'finished', 'cancelled'],
    default: 'waiting',
  })
  status: DebateStatus;

  @Column({ type: 'int', default: 0 })
  current_turn: number;

  @Column({ type: 'int', default: 12 })
  max_turns: number;

  @Column({ type: 'jsonb', nullable: true })
  result: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'started_at', nullable: true })
  started_at: Date | null;

  @Column({ type: 'timestamp', name: 'finished_at', nullable: true })
  finished_at: Date | null;

  @OneToMany(() => Agent, (agent) => agent.debate)
  agents: Agent[];

  @OneToMany(() => Turn, (turn) => turn.debate)
  turns: Turn[];
}
