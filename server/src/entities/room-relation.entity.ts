import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Debate } from './debate.entity';
import { Agent } from './agent.entity';

export type RelationType = 'ally' | 'neutral' | 'opponent';

@Entity('room_relations')
@Index(['debate_id', 'source_agent_id', 'target_agent_id'], { unique: true })
export class RoomRelation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debate_id: string;

  @Column({ type: 'uuid' })
  source_agent_id: string;

  @Column({ type: 'uuid', nullable: true })
  target_agent_id: string | null;

  @Column({
    type: 'enum',
    enum: ['ally', 'neutral', 'opponent'],
    default: 'neutral',
  })
  relation_type: RelationType;

  @Column({ type: 'int', default: 0 })
  strength: number;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @ManyToOne(() => Debate)
  debate: Debate;

  @ManyToOne(() => Agent)
  source_agent: Agent;

  @ManyToOne(() => Agent, { nullable: true })
  target_agent: Agent | null;
}
