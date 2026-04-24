import { Injectable, NotFoundException } from '@nestjs/common';
import { PERSONAS, type PersonaConfig } from '../data/personas';

// ─── Response Types ────────────────────────────────────────────────

export interface PersonaListItem {
  key: string;
  name: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  is_premium: boolean;
  emoji: string;
  color: string;
  aggressiveness: number;
  patience: number;
  influence_power: number;
  style: string;
}

export interface PersonaDetail extends PersonaListItem {
  opening_style: string;
  counter_style: string;
  escalation_trigger: string;
  deescalation_trigger: string;
}

// ─── Service ────────────────────────────────────────────────────────

@Injectable()
export class PersonaService {
  /**
   * List all available personas, optionally filtered by difficulty.
   */
  getAll(difficulty?: string): PersonaListItem[] {
    let personas = PERSONAS;

    if (difficulty) {
      personas = personas.filter(p => p.difficulty === difficulty);
    }

    return personas.map(this.toListItem);
  }

  /**
   * Get a specific persona by key or name.
   */
  getById(id: string): PersonaDetail {
    const persona = PERSONAS.find(p => p.key === id || p.name === id);
    if (!persona) {
      throw new NotFoundException(`Persona not found: ${id}`);
    }
    return this.toDetail(persona);
  }

  /**
   * Filter personas by difficulty level.
   */
  getByDifficulty(difficulty: string): PersonaListItem[] {
    const personas = PERSONAS.filter(p => p.difficulty === difficulty);
    if (personas.length === 0) {
      throw new NotFoundException(`No personas found with difficulty: ${difficulty}`);
    }
    return personas.map(this.toListItem);
  }

  // ── Private Helpers ──────────────────────────────────────────────

  private toListItem(p: PersonaConfig): PersonaListItem {
    return {
      key: p.key,
      name: p.name,
      title: p.title,
      description: p.description,
      category: p.category,
      difficulty: p.difficulty,
      is_premium: p.is_premium,
      emoji: p.emoji,
      color: p.color,
      aggressiveness: p.aggressiveness,
      patience: p.patience,
      influence_power: p.influence_power,
      style: p.style,
    };
  }

  private toDetail(p: PersonaConfig): PersonaDetail {
    return {
      ...this.toListItem(p),
      opening_style: p.opening_style,
      counter_style: p.counter_style,
      escalation_trigger: p.escalation_trigger,
      deescalation_trigger: p.deescalation_trigger,
    };
  }
}
