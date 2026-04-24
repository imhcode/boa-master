import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
} from 'typeorm';
import { Debate } from './debate.entity';
import { User } from './user.entity';

@Entity('scores')
export class Score {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debate_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'int', name: 'logic_score', default: 0 })
  logic_score: number;

  @Column({ type: 'int', name: 'defense_score', default: 0 })
  defense_score: number;

  @Column({ type: 'int', name: 'consistency_score', default: 0 })
  consistency_score: number;

  @Column({ type: 'int', name: 'total_score', default: 0 })
  total_score: number;

  @Column({ type: 'int', name: 'xp_gained', default: 0 })
  xp_gained: number;

  @Column({ type: 'jsonb', nullable: true })
  badges: Record<string, unknown>[] | null;

  @Column({ type: 'jsonb', nullable: true })
  insights: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @ManyToOne(() => Debate)
  debate: Debate;

  @ManyToOne(() => User, (user) => user.scores)
  user: User;
}
