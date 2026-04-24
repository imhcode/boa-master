/**
 * BY ONE AYO — Tension System
 * Manages agent tension: 0–100 (calm → engaged → heated)
 * Pure functions — no side effects
 */

import { clamp, classifyTension } from './types';
import type { AgentState, TensionState } from '../types/debate.types';
import type { TensionEventType, EngineConfig } from './types';

/**
 * Update a single agent's tension based on an event.
 * Tension is multiplied by agent aggressiveness.
 * After applying event impact, tension decays by config amount.
 */
export function updateTension(
  agent: AgentState,
  event: TensionEventType,
  config: EngineConfig,
): { tension: number; state: TensionState } {
  const baseImpact = config.tensionImpactMap[event] ?? 0;

  // Multiply by aggressiveness if enabled
  const delta = config.tensionMultiplierByAggressiveness
    ? baseImpact * agent.config.aggressiveness
    : baseImpact;

  // Apply impact + decay
  const newTension = clamp(agent.tension + delta - config.tensionDecayPerTurn, 0, 100);
  const state = classifyTension(newTension, config.tensionThresholds);

  return { tension: newTension, state };
}

/**
 * Batch update tension for multiple agents (e.g. coalition attack hits all allies).
 */
export function updateTensionBatch(
  agents: AgentState[],
  event: TensionEventType,
  config: EngineConfig,
): Map<string, { tension: number; state: TensionState }> {
  const results = new Map<string, { tension: number; state: TensionState }>();
  for (const agent of agents) {
    results.set(agent.id, updateTension(agent, event, config));
  }
  return results;
}

/**
 * Check if an agent's tension is in "clash zone" (heated).
 * Triggers visual effects on the frontend.
 */
export function isInClashZone(agent: AgentState, config: EngineConfig): boolean {
  return agent.tension >= config.tensionThresholds.engaged;
}

/**
 * Get tension level description for UI display.
 */
export function getTensionDescription(tension: number): string {
  if (tension >= 95) return 'Critical';
  if (tension >= 85) return 'Intense';
  if (tension >= 70) return 'Heated';
  if (tension >= 50) return 'Tense';
  if (tension >= 30) return 'Engaged';
  if (tension >= 15) return 'Warming Up';
  return 'Calm';
}
