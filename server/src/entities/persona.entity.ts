import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PersonaDifficulty = 'easy' | 'medium' | 'hard' | 'extreme';

@Entity('personas')
export class Persona {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  key: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  title: string | null;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 500, nullable: true, name: 'avatar_url' })
  avatar_url: string | null;

  @Column({ type: 'jsonb' })
  personality: Record<string, unknown>;

  @Column({ type: 'boolean', name: 'is_premium', default: false })
  is_premium: boolean;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  is_active: boolean;

  @Column({ type: 'varchar', length: 100 })
  category: string;

  @Column({
    type: 'enum',
    enum: ['easy', 'medium', 'hard', 'extreme'],
    default: 'medium',
  })
  difficulty: PersonaDifficulty;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
