import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Debate } from './debate.entity';
import { Score } from './score.entity';

export type AuthProvider = 'guest' | 'email' | 'google';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255, unique: true, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  password_hash: string | null;

  @Column({ type: 'varchar', length: 100 })
  display_name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatar_url: string | null;

  @Column({ type: 'varchar', length: 255, unique: true, nullable: true })
  google_id: string | null;

  @Column({ type: 'boolean', default: false })
  is_verified: boolean;

  @Column({ type: 'varchar', length: 20, default: 'guest' })
  auth_provider: AuthProvider;

  @Column({ type: 'varchar', length: 6, nullable: true })
  verification_pin: string | null;

  @Column({ type: 'timestamp', nullable: true })
  verification_pin_expires_at: Date | null;

  @Column({ type: 'boolean', default: true })
  is_guest: boolean;

  @Column({ type: 'boolean', default: false })
  is_premium: boolean;

  @Column({ type: 'int', default: 0 })
  xp: number;

  @Column({ type: 'int', default: 1 })
  level: number;

  @Column({ type: 'int', default: 0 })
  debates_completed: number;

  @Column({ type: 'int', default: 0 })
  wins: number;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @OneToMany(() => Debate, (debate) => debate.user)
  debates: Debate[];

  @OneToMany(() => Score, (score) => score.user)
  scores: Score[];
}
