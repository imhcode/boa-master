/**
 * BY ONE AYO — Alignment System
 * Manages agent alignment: -100 → +100 (opponent → neutral → ally)
 * Pure functions — no side effects
 */

import { clamp, classifyAlignment } from './types';
import type { AgentState, AlignmentState } from '../types/debate.types';
import type { AlignmentEventType, EngineConfig } from './types';

/**
 * Update a single agent's alignment based on an event.
 * Alignment delta is multiplied by agent's influence_power.
 * Automatically reclassifies agent mode (ally/neutral/opponent).
 */
export function updateAlignment(
  agent: AgentState,
  event: AlignmentEventType,
  config: EngineConfig,
): { alignment: number; state: AlignmentState; mode: 'ally' | 'neutral' | 'opponent' } {
  const baseDelta = config.alignmentImpactMap[event] ?? 0;

  // Multiply by influence_power if enabled
  const delta = config.alignmentMultiplierByInfluence
    ? baseDelta * (agent.config.influence_power ?? 1)
    : baseDelta;

  const newAlignment = clamp(agent.alignment + delta, -100, 100);

  // Ally alignment floor: allies (and former allies) can't drop below -20
  // This makes it harder to fully turn against the user once they've been an ally
  const ALLY_ALIGNMENT_FLOOR = -20;
  if (agent.mode === 'ally' || agent.wasAlly) {
    return {
      alignment: Math.max(newAlignment, ALLY_ALIGNMENT_FLOOR),
      state: classifyAlignment(Math.max(newAlignment, ALLY_ALIGNMENT_FLOOR), config.alignmentThresholds),
      mode: determineMode(Math.max(newAlignment, ALLY_ALIGNMENT_FLOOR), config),
    };
  }

  const state = classifyAlignment(newAlignment, config.alignmentThresholds);

  // Determine mode from alignment
  let mode: 'ally' | 'neutral' | 'opponent';
  if (newAlignment > config.alignmentThresholds.ally) {
    mode = 'ally';
  } else if (newAlignment < config.alignmentThresholds.opponent) {
    mode = 'opponent';
  } else {
    mode = 'neutral';
  }

  return { alignment: newAlignment, state, mode };
}

/** Helper: determine mode from alignment value */
function determineMode(alignment: number, config: EngineConfig): 'ally' | 'neutral' | 'opponent' {
  if (alignment > config.alignmentThresholds.ally) return 'ally';
  if (alignment < config.alignmentThresholds.opponent) return 'opponent';
  return 'neutral';
}

/**
 * Get alignment level description for UI display.
 */
export function getAlignmentDescription(alignment: number): string {
  if (alignment >= 80) return 'Strong Ally';
  if (alignment >= 60) return 'Ally';
  if (alignment >= 40) return 'Sympathetic';
  if (alignment >= 20) return 'Leaning Positive';
  if (alignment >= -20) return 'Neutral';
  if (alignment >= -40) return 'Skeptical';
  if (alignment >= -60) return 'Opponent';
  if (alignment >= -80) return 'Strong Opponent';
  return 'Hostile';
}

/**
 * Check if an agent's alignment has shifted significantly.
 * Used for triggering UI notifications (e.g., "Skeptic is now your ally!").
 */
export function hasSignificantShift(oldAlignment: number, newAlignment: number, threshold = 20): boolean {
  return Math.abs(newAlignment - oldAlignment) >= threshold;
}

/**
 * Check if alignment crossed a boundary (neutral→ally, neutral→opponent, etc.)
 */
export function hasCrossedBoundary(
  oldAlignment: number,
  newAlignment: number,
  config: EngineConfig,
): { crossed: boolean; from: AlignmentState; to: AlignmentState } {
  const from = classifyAlignment(oldAlignment, config.alignmentThresholds);
  const to = classifyAlignment(newAlignment, config.alignmentThresholds);
  return { crossed: from !== to, from, to };
}
