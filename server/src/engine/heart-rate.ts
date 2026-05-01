/**
 * BY ONE AYO — Heart Rate System (Simulated)
 * Simulates user's heart rate based on typing behavior.
 * Range: 70–140 (normal → engaged → high)
 * Pure functions — no side effects
 */

import { clamp, classifyHr } from './types';
import type { UserState, HrState } from '../types/debate.types';
import type { InputMetrics, EngineConfig } from './types';

/**
 * Update user's simulated heart rate based on input metrics.
 * Fast typing, long pauses, and corrections all increase HR.
 * Natural decay brings HR back to baseline.
 */
export function updateHR(
  user: UserState,
  metrics: InputMetrics,
  config: EngineConfig,
  avgAgentTension?: number,
): { hr: number; state: HrState } {
  let delta = 0;

  // Ambient tension from agent aggression (works even without typing data)
  if (avgAgentTension !== undefined && avgAgentTension > 30) {
    delta += Math.round((avgAgentTension - 30) / 10); // +1 per 10 tension above 30
  }

  // Fast typing increases stress
  if (metrics.typingSpeed >= config.hrFastTypingThreshold) {
    delta += config.hrFastTypingDelta;
  }

  // Long pauses (hesitation) increase stress
  if (metrics.timeSinceLastAction >= config.hrLongPauseThreshold) {
    delta += config.hrLongPauseDelta;
  }

  // Corrections indicate uncertainty
  if (metrics.corrections > 0) {
    delta += config.hrCorrectionsDelta * Math.min(metrics.corrections, 3); // cap at 3x
  }

  // Apply delta with decay
  const newHr = clamp(user.hr + delta - config.hrDecayPerTurn, config.hrMin, config.hrMax);
  const state = classifyHr(newHr, config.hrThresholds);

  return { hr: newHr, state };
}

/**
 * Spike HR by a specific amount (e.g. during auto attack).
 */
export function spikeHR(
  user: UserState,
  amount: number,
  config: EngineConfig,
): { hr: number; state: HrState } {
  const newHr = clamp(user.hr + amount, config.hrMin, config.hrMax);
  const state = classifyHr(newHr, config.hrThresholds);
  return { hr: newHr, state };
}

/**
 * Reduce HR by a specific amount (e.g. calm action).
 */
export function reduceHR(
  user: UserState,
  amount: number,
  config: EngineConfig,
): { hr: number; state: HrState } {
  const newHr = clamp(user.hr - amount, config.hrMin, config.hrMax);
  const state = classifyHr(newHr, config.hrThresholds);
  return { hr: newHr, state };
}

/**
 * Get HR description for UI display.
 */
export function getHRDescription(hr: number): string {
  if (hr >= 130) return 'Pounding';
  if (hr >= 110) return 'Racing';
  if (hr >= 90) return 'Elevated';
  return 'Steady';
}

/**
 * Build InputMetrics from raw user typing data.
 * This is the entry point — frontend sends raw data, this normalizes it.
 */
export function buildInputMetrics(raw: {
  typedChars: number;
  typingDurationMs: number;
  corrections: number;
  timeSinceLastAction: number;
}): InputMetrics {
  return {
    typingSpeed: raw.typingDurationMs > 0
      ? (raw.typedChars / raw.typingDurationMs) * 1000  // chars/sec
      : 0,
    hesitations: raw.timeSinceLastAction > 3000 ? 1 : 0,
    corrections: raw.corrections,
    timeSinceLastAction: raw.timeSinceLastAction,
  };
}
