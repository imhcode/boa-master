/**
 * BY ONE AYO — Main State Machine
 * Core engine that orchestrates tension, alignment, HR, and actions.
 * All functions are PURE (no side effects, return new objects).
 */

import type {
  AgentState,
  AgentConfig,
  UserState,
  SessionState,
  DebateMode,
  AlignmentState,
} from '../types/debate.types';
import type {
  EngineConfig,
  ActionEvent,
  EngineEvent,
  InputMetrics,
} from './types';
import { generateId, classifyTension } from './types';
import { updateHR } from './heart-rate';
import {
  processCounterAction,
  processDefendAction,
  processCalmAction,
  processWalkOut,
  processMessageAction,
} from './actions';

// ── State Transition Enforcement ──

import type { SessionPhase } from '../types/debate.types';

const ALLOWED_TRANSITIONS: Record<SessionPhase, SessionPhase[]> = {
  idle:         ['agent_turn', 'end'],
  user_turn:    ['agent_turn', 'clash', 'auto_attack', 'last_stand', 'end'],
  agent_turn:   ['user_turn', 'clash', 'auto_attack', 'last_stand', 'end'],
  clash:        ['agent_turn', 'user_turn', 'auto_attack', 'last_stand', 'end'],
  auto_attack:  ['user_turn', 'agent_turn', 'last_stand', 'end'],
  last_stand:   ['user_turn', 'end'],
  end:          [],
};

/**
 * Check if a state transition from `from` to `to` is allowed.
 * Pure function — no side effects.
 */
export function canTransition(from: SessionPhase, to: SessionPhase): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Get all allowed transitions from a given phase.
 */
export function getAllowedTransitions(from: SessionPhase): SessionPhase[] {
  return ALLOWED_TRANSITIONS[from] ?? [];
}

// ── Engine State (immutable snapshot) ──

export interface EngineState {
  agents: AgentState[];
  user: UserState;
  session: SessionState;
  topic: string;
  mode: DebateMode;
}

// ── Apply Event Result ──

export interface ApplyEventResult {
  state: EngineState;
  events: EngineEvent[];
}

// ── Create Initial State ──

/**
 * Creates a fresh debate state from agent configs.
 * All agents start at tension: 0, alignment: 0, trust: 50, mode: neutral.
 */
export function createInitialState(
  agents: AgentConfig[],
  mode: DebateMode,
  topic: string,
): EngineState {
  const now = Date.now();

  return {
    agents: agents.map(config => {
      const isAlly = config.initialRole === 'ally';
      return {
        id: generateId(),
        name: config.name,
        tension: 0,
        alignment: isAlly ? 50 : -20,
        trust: isAlly ? 75 : 30,
        mode: (isAlly ? 'ally' : 'opponent') as AlignmentState,
        config,
        cooldowns: {
          autoAttackUntil: 0,
        },
        hasUsedAutoAttack: false,
        hasUsedLastStand: false,
        wasAlly: isAlly || undefined,
      };
    }),
    user: {
      hr: 80,
      hrState: 'normal',
      lastInputAt: now,
      lastArgumentStrength: 'none',
    },
    session: {
      turn: 0,
      activeAgent: null,
      phase: 'idle',
      autoAttackCount: 0,
      userImmunityUntil: 0,
    },
    topic,
    mode,
  };
}

// ── Apply Event (CORE function) ──

/**
 * Process a user action and return new immutable state + list of changes.
 * This is the central function of the engine.
 */
export function applyEvent(
  state: EngineState,
  event: ActionEvent,
  config: EngineConfig,
): ApplyEventResult {
  const allEvents: EngineEvent[] = [];

  // 1. Update user HR via heart-rate system
  const defaultMetrics: InputMetrics = {
    typingSpeed: 0,
    hesitations: 0,
    corrections: 0,
    timeSinceLastAction: Date.now() - state.user.lastInputAt,
  };

  const metrics = event.metrics ?? defaultMetrics;
  const avgTension = state.agents.reduce((sum, a) => sum + a.tension, 0) / state.agents.length;
  const hrResult = updateHR(state.user, metrics, config, avgTension);

  if (hrResult.hr !== state.user.hr) {
    allEvents.push({
      type: 'hr_update',
      old: state.user.hr,
      new: hrResult.hr,
      state: hrResult.state,
    });
  }

  let updatedUser: UserState = {
    ...state.user,
    hr: hrResult.hr,
    hrState: hrResult.state,
    lastInputAt: Date.now(),
  };

  let updatedAgents = state.agents.map(a => ({ ...a }));
  let updatedSession = { ...state.session };

  // 2. Determine action effects based on event type
  switch (event.type) {
    case 'counter': {
      const targetId = event.targetAgent;
      if (targetId) {
        updatedAgents = updatedAgents.map(agent => {
          if (agent.id === targetId) {
            const result = processCounterAction(agent, updatedUser, config);
            allEvents.push(...result.events);
            updatedUser = result.user;
            return result.agent;
          }
          return agent;
        });
      }
      break;
    }

    case 'defend': {
      const result = processDefendAction(updatedUser, config);
      allEvents.push(...result.events);
      updatedUser = result.user;
      break;
    }

    case 'calm': {
      const result = processCalmAction(updatedAgents, updatedUser, config);
      allEvents.push(...result.events);
      updatedAgents = result.agents;
      updatedUser = result.user;
      break;
    }

    case 'walk_out': {
      const result = processWalkOut(updatedSession);
      allEvents.push(...result.events);
      updatedSession = result.session;
      break;
    }

    case 'message': {
      const targetId = event.targetAgent;
      if (targetId) {
        const strength = event.messageStrength ?? 'none';
        updatedAgents = updatedAgents.map(agent => {
          if (agent.id === targetId) {
            const result = processMessageAction(
              agent,
              updatedUser,
              { messageStrength: strength },
              config,
            );
            allEvents.push(...result.events);
            updatedUser = result.user;
            return result.agent;
          }
          return agent;
        });
      }
      break;
    }
  }

  // 3. Increment turn count (only for non-walk_out actions)
  if (event.type !== 'walk_out') {
    updatedSession = {
      ...updatedSession,
      turn: updatedSession.turn + 1,
    };
  }

  return {
    state: {
      ...state,
      agents: updatedAgents,
      user: updatedUser,
      session: updatedSession,
    },
    events: allEvents,
  };
}

// ── Debate State ──

/**
 * Get the overall debate state based on max tension across all agents.
 */
export function getState(
  state: EngineState,
): 'calm' | 'engaged' | 'heated' | 'critical' {
  if (state.agents.length === 0) return 'calm';

  const maxTension = Math.max(...state.agents.map(a => a.tension));

  if (maxTension >= 95) return 'critical';
  if (maxTension >= 70) return 'heated';
  if (maxTension >= 30) return 'engaged';
  return 'calm';
}

// ── End Condition Checks ──

/**
 * Check if the debate should end.
 * Returns { ended, reason } — reason is undefined if debate continues.
 */
export function shouldEndDebate(
  state: EngineState,
  config: EngineConfig,
): { ended: boolean; reason?: string } {
  // Turn limit reached
  if (state.session.turn >= config.maxTurns) {
    return { ended: true, reason: 'turn_limit' };
  }

  // Walk out
  if (state.session.phase === 'end') {
    return { ended: true, reason: 'walk_out' };
  }

  // All allies (user wins)
  if (state.agents.length > 0 && state.agents.every(a => a.mode === 'ally')) {
    return { ended: true, reason: 'all_allies' };
  }

  // All opponents (user loses) — but NOT if coalition just formed this turn
  // Coalition is a recoverable event, not an instant loss.
  // The caller (debate-engine) should skip this check when coalition is active.
  const activeAgents = state.agents.filter(a => !a.hasUsedLastStand);
  if (
    activeAgents.length > 0 &&
    activeAgents.every(a => a.mode === 'opponent')
  ) {
    return { ended: true, reason: 'all_opponents' };
  }

  // Coalition overwhelm: 2+ agents aligned as opponents with alignment < threshold
  const coalitionCount = state.agents.filter(
    a => a.alignment < config.coalitionAlignmentThreshold,
  ).length;

  if (coalitionCount >= config.coalitionMinAgents) {
    // Check if user HR is critically high — that's the overwhelm condition
    if (state.user.hrState === 'high' && state.user.hr >= config.lastStandHrThreshold) {
      return { ended: true, reason: 'coalition_overwhelm' };
    }
  }

  return { ended: false };
}

// ── Active Agents ──

/**
 * Filter out exhausted or inactive agents from the list.
 * Agents are considered inactive if they've used last stand (exhausted).
 */
export function getActiveAgents(agents: AgentState[]): AgentState[] {
  return agents.filter(a => !a.hasUsedLastStand);
}
