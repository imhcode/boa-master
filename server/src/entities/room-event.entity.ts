import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { Debate } from './debate.entity';
import { Agent } from './agent.entity';

export type RoomEventType =
  | 'agent_mention'
  | 'agent_reply'
  | 'ally_forming'
  | 'clash_between_agents'
  | 'coalition_signal'
  | 'silent_agreement'
  | 'intervention';

@Entity('room_events')
@Index(['debate_id', 'turn'])
export class RoomEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debate_id: string;

  @Column({ type: 'int' })
  turn: number;

  @Column({
    type: 'enum',
    enum: [
      'agent_mention',
      'agent_reply',
      'ally_forming',
      'clash_between_agents',
      'coalition_signal',
      'silent_agreement',
      'intervention',
    ],
  })
  event_type: RoomEventType;

  @Column({ type: 'uuid', nullable: true })
  source_agent_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  target_agent_id: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @ManyToOne(() => Debate)
  debate: Debate;

  @ManyToOne(() => Agent, { nullable: true })
  source_agent: Agent | null;

  @ManyToOne(() => Agent, { nullable: true })
  target_agent: Agent | null;
}
