import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Debate } from './debate.entity';
import { Agent } from './agent.entity';

export type TurnType = 'user' | 'agent' | 'system' | 'auto_attack' | 'last_stand' | 'brainstorm_agent' | 'brainstorm_user' | 'synthesis' | 'revision';

@Entity('turns')
export class Turn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debate_id: string;

  @Column({ type: 'uuid', nullable: true })
  agent_id: string | null;

  @Column({ type: 'int' })
  turn_number: number;

  @Column({ type: 'text' })
  content: string;

  @Column({
    type: 'enum',
    enum: ['user', 'agent', 'system', 'auto_attack', 'last_stand', 'brainstorm_agent', 'brainstorm_user', 'synthesis', 'revision'],
    name: 'turn_type',
  })
  turn_type: TurnType;

  @Column({ type: 'int', name: 'tension_before' })
  tension_before: number;

  @Column({ type: 'int', name: 'tension_after' })
  tension_after: number;

  @Column({ type: 'jsonb', name: 'alignment_snapshot' })
  alignment_snapshot: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @ManyToOne(() => Debate, (debate) => debate.turns)
  @JoinColumn({ name: 'debate_id' })
  debate: Debate;

  @ManyToOne(() => Agent, { nullable: true })
  @JoinColumn({ name: 'agent_id' })
  agent: Agent | null;
}
