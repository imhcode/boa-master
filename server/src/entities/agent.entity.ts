import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Debate } from './debate.entity';

export type AgentRole = 'opponent' | 'ally' | 'facilitator' | 'builder' | 'challenger' | 'innovator';
export type AgentStyle = 'strategic' | 'aggressive' | 'calm' | 'analytical' | 'emotional';

@Entity('agents')
export class Agent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debate_id: string;

  @Column({ type: 'varchar', length: 100 })
  persona_id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: ['opponent', 'ally', 'facilitator', 'builder', 'challenger', 'innovator'] })
  role: AgentRole;

  @Column({ type: 'float', default: 0 })
  tension: number;

  @Column({ type: 'float', default: 0 })
  alignment: number;

  @Column({ type: 'float', default: 50 })
  trust: number;

  @Column({ type: 'float', default: 70 })
  patience: number;

  @Column({ type: 'float', default: 50 })
  aggressiveness: number;

  @Column({ type: 'float', default: 30 })
  influence_power: number;

  @Column({
    type: 'varchar',
    length: 50,
    enum: ['strategic', 'aggressive', 'calm', 'analytical', 'emotional'],
  })
  style: AgentStyle;

  @Column({ type: 'boolean', default: false })
  is_defeated: boolean;

  @Column({ type: 'boolean', name: 'boss_moment_used', default: false })
  boss_moment_used: boolean;

  @Column({ type: 'int', name: 'boss_moment_count', default: 0 })
  boss_moment_count: number;

  @Column({ type: 'boolean', name: 'last_stand_available', default: false })
  last_stand_available: boolean;

  @Column({ type: 'boolean', name: 'last_stand_used', default: false })
  last_stand_used: boolean;

  @Column({ type: 'jsonb', nullable: true })
  state_snapshot: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @ManyToOne(() => Debate, (debate) => debate.agents)
  debate: Debate;
}
