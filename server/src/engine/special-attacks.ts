/**
 * BY ONE AYO — Special Attack Systems
 * Auto Attack (Boss Moment) and Last Stand (Premium) implementations.
 * All functions are PURE (no side effects, return new objects).
 */

import type {
  AgentState,
  UserState,
  SessionState,
  SessionPhase,
  AutoAttackTelegraph,
  AutoAttackImpact,
  LastStandEvent,
} from '../types/debate.types';

import type { EngineConfig } from './types';
import { DEFAULT_ENGINE_CONFIG, clamp } from './types';

// ── Local Types ──

export type AutoAttackType =
  | 'logic_nuke'
  | 'reality_check'
  | 'emotional_strike'
  | 'coalition_ultimatum';

export type LastStandType =
  | 'broken_trust_rant'
  | 'fact_barrage'
  | 'emotional_nuke'
  | 'the_question'
  | 'walk_away_threat';

export type LastStandOutcome =
  | 'user_counters'
  | 'user_ignores'
  | 'agent_walks_out'
  | 'mutual_respect';

export interface AutoAttackTriggerResult {
  impact: AutoAttackImpact;
  updatedAgent: AgentState;
  updatedSession: SessionState;
}

export interface AutoAttackAftermathResult {
  aftermath: { effects: string[] };
  updatedAgent: AgentState;
  updatedSession: SessionState;
}

export interface LastStandSpecialAction {
  name: string;
  description: string;
  duration: number;
  bonus: string;
  penalty: string;
}

export interface LastStandPhaseResult {
  event: LastStandEvent;
  updatedAgent: AgentState;
  updatedSession: SessionState;
  specialAction?: LastStandSpecialAction;
}

export interface LastStandOutcomeResult {
  updatedAgent: AgentState;
  updatedSession: SessionState;
}

// ── Auto Attack (Boss Moment) — Section 32.6 ──

/**
 * Check if an agent can trigger an auto attack.
 * ALL conditions must be true simultaneously — this is a rare event.
 */
export function canAutoAttack(
  agent: AgentState,
  user: UserState,
  session: SessionState,
  now: number,
  config: EngineConfig = DEFAULT_ENGINE_CONFIG,
): boolean {
  return (
    agent.tension >= config.autoAttackTensionThreshold &&
    agent.trust < config.autoAttackTrustThreshold &&
    user.lastArgumentStrength === 'weak' &&
    now > agent.cooldowns.autoAttackUntil &&
    !agent.hasUsedAutoAttack &&
    session.autoAttackCount < config.autoAttackMaxPerDebate
  );
}

/**
 * Generate the telegraph event before an auto attack.
 * 3 second dramatic pause with visual buildup and countdown.
 */
export function telegraphAutoAttack(agent: AgentState): AutoAttackTelegraph {
  return {
    event: 'auto_attack_telegraph',
    agent: agent.name,
    phase: 'dramatic_pause',
    duration: 3000,
    effects: [
      'freeze_chat',
      'heartbeat_accelerate',
      'tension_bar_pulse',
      'agent_glow',
    ],
    countdown: true,
  };
}

/**
 * Determine auto attack type based on agent context.
 */
function determineAutoAttackType(agent: AgentState): AutoAttackType {
  if (agent.trust < 10) return 'emotional_strike';
  if (agent.tension >= 98) return 'logic_nuke';
  if (agent.alignment < -70) return 'coalition_ultimatum';
  return 'reality_check';
}

/**
 * Execute the auto attack — sets flags, updates state, returns impact event.
 * Max 1x per agent, max 2x per debate. 30s cooldown after trigger.
 */
export function triggerAutoAttack(
  agent: AgentState,
  session: SessionState,
  config: EngineConfig = DEFAULT_ENGINE_CONFIG,
): AutoAttackTriggerResult {
  const now = Date.now();
  const attackType = determineAutoAttackType(agent);

  const updatedAgent: AgentState = {
    ...agent,
    hasUsedAutoAttack: true,
    cooldowns: {
      ...agent.cooldowns,
      autoAttackUntil: now + config.autoAttackCooldown,
    },
  };

  const updatedSession: SessionState = {
    ...session,
    autoAttackCount: session.autoAttackCount + 1,
    phase: 'auto_attack' as SessionPhase,
  };

  const impact: AutoAttackImpact = {
    event: 'auto_attack',
    agent: agent.name,
    type: attackType,
    strength: 'critical',
    effects: [
      'screen_shake',
      'full_blur',
      'full_screen_impact',
      'agent_stand_up',
      'flash_red',
      'impact_sound_special',
    ],
    duration: 5000,
    message: '', // Populated by LLM
  };

  return { impact, updatedAgent, updatedSession };
}

/**
 * Process the aftermath of an auto attack.
 * Tension drops (min 70), user gets brief immunity, phase returns to user_turn.
 */
export function autoAttackAftermath(
  agent: AgentState,
  session: SessionState,
  config: EngineConfig = DEFAULT_ENGINE_CONFIG,
): AutoAttackAftermathResult {
  const now = Date.now();

  const updatedAgent: AgentState = {
    ...agent,
    tension: Math.max(agent.tension - 15, 70),
  };

  const updatedSession: SessionState = {
    ...session,
    userImmunityUntil: now + config.autoAttackImmunityDuration,
    phase: 'user_turn' as SessionPhase,
  };

  const aftermath = {
    effects: [
      'slow_unblur',
      'hr_decelerate',
      'resume_chat',
    ],
  };

  return { aftermath, updatedAgent, updatedSession };
}

// ── Last Stand (Premium) — Section 32.6b ──

/**
 * Check if the last opponent can trigger a Last Stand.
 * Requires premium, exactly 1 opponent with at least 1 ally, and extreme conditions.
 */
export function canLastStand(
  agents: AgentState[],
  user: UserState,
  _session: SessionState,
  now: number,
  config: EngineConfig = DEFAULT_ENGINE_CONFIG,
  isPremium: boolean = false,
): boolean {
  if (!isPremium) return false;

  const opponents = agents.filter(a => a.mode === 'opponent');
  const allies = agents.filter(a => a.mode === 'ally');

  if (opponents.length !== 1 || allies.length < 1) return false;

  const lastOpponent = opponents[0];

  return (
    lastOpponent.tension >= config.lastStandTensionThreshold &&
    lastOpponent.trust < config.lastStandTrustThreshold &&
    lastOpponent.alignment <= config.lastStandAlignmentThreshold &&
    user.hrState === 'high' &&
    user.hr >= config.lastStandHrThreshold &&
    !lastOpponent.hasUsedLastStand &&
    now > lastOpponent.cooldowns.autoAttackUntil
  );
}

/**
 * Phase 1 — The Silence (4 seconds).
 * All agents go quiet, chat dims, last opponent pulses with dark aura.
 */
export function lastStandPhase1Silence(agent: AgentState): LastStandEvent {
  return {
    event: 'last_stand_silence',
    agent: agent.name,
    phase: 'silence',
    duration: 4000,
    effects: [
      'all_agents_stop',
      'chat_dim',
      'last_opponent_glow',
      'heartbeat_slow',
      'vibration_pattern',
    ],
  };
}

/**
 * Phase 2 — The Stand (2 seconds).
 * Opponent stands up, screen darkens, allies visually retreat.
 */
export function lastStandPhase2TheStand(agent: AgentState): LastStandEvent {
  return {
    event: 'last_stand_the_stand',
    agent: agent.name,
    phase: 'stand',
    duration: 2000,
    effects: [
      'opponent_stands_up',
      'screen_darken',
      'red_vignette',
      'single_drum_beat',
      'allies_retreat_visual',
    ],
  };
}

/**
 * Phase 3 — The Eruption (6 seconds).
 * The devastating multi-phase attack. Sets last stand flags, 60s cooldown.
 */
export function lastStandPhase3Eruption(
  agent: AgentState,
  session: SessionState,
  config: EngineConfig = DEFAULT_ENGINE_CONFIG,
): LastStandPhaseResult {
  const now = Date.now();

  const updatedAgent: AgentState = {
    ...agent,
    hasUsedLastStand: true,
    cooldowns: {
      ...agent.cooldowns,
      autoAttackUntil: now + config.lastStandCooldown,
    },
  };

  const updatedSession: SessionState = {
    ...session,
    phase: 'last_stand' as SessionPhase,
  };

  const event: LastStandEvent = {
    event: 'last_stand_eruption',
    agent: agent.name,
    phase: 'eruption',
    duration: 6000,
    effects: [
      'screen_shake_heavy',
      'full_red_flash',
      'opponent_full_screen',
      'text_rain',
      'impact_sound_ultimate',
      'allies_stunned',
      'user_hr_spike',
    ],
    message: '', // Populated by LLM
  };

  return { event, updatedAgent, updatedSession };
}

/**
 * Phase 4 — The Dust (5 seconds).
 * Recovery phase with glowing ultimate counter button (8s window).
 */
export function lastStandPhase4Dust(
  agent: AgentState,
  session: SessionState,
  config: EngineConfig = DEFAULT_ENGINE_CONFIG,
): LastStandPhaseResult {
  const now = Date.now();

  const updatedAgent: AgentState = {
    ...agent,
    tension: Math.max(agent.tension - 30, 60),
  };

  const updatedSession: SessionState = {
    ...session,
    userImmunityUntil: now + config.lastStandImmunityDuration,
    phase: 'user_turn' as SessionPhase,
  };

  const event: LastStandEvent = {
    event: 'last_stand_dust',
    agent: agent.name,
    phase: 'dust',
    duration: 5000,
    effects: [
      'slow_brighten',
      'dust_particles',
      'opponent_exhausted',
      'allies_recover',
      'whisper_sound',
      'enable_counter_button',
    ],
  };

  const specialAction: LastStandSpecialAction = {
    name: 'ultimate_counter',
    description: 'User gets ONE chance to counter with ally support',
    duration: 8000,
    bonus: 'If countered, opponent alignment jumps +25 (huge swing)',
    penalty: 'If missed, opponent recovers and debate continues 1v2',
  };

  return { event, updatedAgent, updatedSession, specialAction };
}

/**
 * Determine the Last Stand attack type based on agent state.
 */
export function getLastStandType(agent: AgentState): LastStandType {
  if (agent.trust < 5 && agent.alignment <= -95) return 'broken_trust_rant';
  if (agent.tension >= 99) return 'fact_barrage';
  if (agent.trust < 10) return 'emotional_nuke';
  if (agent.alignment <= -95) return 'walk_away_threat';
  return 'the_question';
}

/**
 * Process the outcome of a Last Stand event.
 * Returns updated agent and session based on the user's response.
 */
export function processLastStandOutcome(
  outcome: LastStandOutcome,
  agent: AgentState,
  session: SessionState,
): LastStandOutcomeResult {
  switch (outcome) {
    case 'user_counters': {
      // User + ally counter → opponent alignment jumps +25
      return {
        updatedAgent: {
          ...agent,
          alignment: clamp(agent.alignment + 25, -100, 100),
          tension: Math.max(agent.tension - 20, 40),
        },
        updatedSession: session,
      };
    }

    case 'user_ignores': {
      // User does nothing → opponent stays as-is
      return {
        updatedAgent: { ...agent },
        updatedSession: session,
      };
    }

    case 'agent_walks_out': {
      // Agent leaves debate (rare, when user ignores + trust near 0)
      return {
        updatedAgent: {
          ...agent,
          tension: 0,
          alignment: -100,
          mode: 'opponent',
        },
        updatedSession: {
          ...session,
          phase: 'agent_turn' as SessionPhase,
        },
      };
    }

    case 'mutual_respect': {
      // User countered well → opponent softens significantly
      return {
        updatedAgent: {
          ...agent,
          alignment: clamp(agent.alignment + 40, -100, 100),
          trust: Math.min(agent.trust + 30, 100),
          tension: Math.max(agent.tension - 35, 30),
          mode: 'neutral' as const,
        },
        updatedSession: session,
      };
    }
  }
}
