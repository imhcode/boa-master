/**
 * BY ONE AYO — Turn Order System
 * Determines which agent speaks next based on context and state.
 * Pure functions — no side effects
 */

import type { AgentState, DebateMode } from '../types/debate.types';
import type { TurnContext, EngineConfig } from './types';

/**
 * Calculate which agent should take the next turn.
 * Priority: mentioned agent > ally (if user was attacked) > highest tension agent (weighted random).
 */
export function calculateNextTurn(
  agents: AgentState[],
  currentAgentId: string | null,
  mode: DebateMode,
  context?: TurnContext,
  config?: Partial<Pick<EngineConfig, 'maxTurns'>>,
  userWasAttacked?: boolean,  // NEW: set when last action was opponent attacking user
): AgentState | null {
  // Filter out agents that aren't in play
  const eligible = agents.filter(a => {
    // Don't pick the same agent twice in a row (unless it's the only one)
    if (a.id === currentAgentId && agents.length > 1) return false;
    return true;
  });

  if (eligible.length === 0) {
    // Fall back to any agent
    return agents.length > 0 ? agents[0] : null;
  }

  // Priority 1: If user mentioned a specific agent, that agent speaks next
  if (context?.mentions && context.mentions.length > 0) {
    const mentioned = eligible.find(
      a => context.mentions.some((m: string) =>
        m.toLowerCase() === a.name.toLowerCase()
      ),
    );
    if (mentioned) return mentioned;
  }

  // Priority 1.5: If user was attacked, ally gets priority to defend
  // 60% chance ally speaks next (not always — keeps it unpredictable)
  if (userWasAttacked && Math.random() < 0.6) {
    const ally = eligible.find(a => a.mode === 'ally');
    if (ally) return ally;
  }

  // Priority 2: Weighted random by tension
  // Higher tension = higher priority (more likely to speak)
  // Ally gets a tension bonus so they speak more frequently
  return weightedRandom(eligible, a => {
    const tensionWeight = a.tension + 1;
    const allyBonus = a.mode === 'ally' ? 20 : 0;  // allies get +20 weight
    return tensionWeight + allyBonus;
  });
}

/**
 * Weighted random selection from an array.
 * Weight function should return a non-negative number.
 * Returns null if array is empty.
 */
export function weightedRandom<T>(
  items: T[],
  weightFn: (item: T) => number,
): T | null {
  if (items.length === 0) return null;

  const weights = items.map(weightFn);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  if (totalWeight <= 0) {
    // Equal weights if all are zero
    return items[Math.floor(Math.random() * items.length)];
  }

  let random = Math.random() * totalWeight;

  for (let i = 0; i < items.length; i++) {
    random -= weights[i];
    if (random <= 0) return items[i];
  }

  return items[items.length - 1]; // fallback
}

/**
 * Determine if it's the user's turn or an agent's turn.
 * In 1v1: alternating (user, agent, user, agent...)
 * In multi: after each agent turn, it's user's turn.
 */
export function isUserTurn(
  currentTurnNumber: number,
  mode: DebateMode,
  agentCount: number,
): boolean {
  if (mode === '1v1') {
    // Even turns = agent, odd turns = user
    return currentTurnNumber % 2 === 1;
  }

  // Multi mode: every other turn is user
  // Turn 0: agent, Turn 1: user, Turn 2: agent, ...
  return currentTurnNumber % 2 === 1;
}

/**
 * Get the turn order for a full debate round.
 * Returns an array of 'user' | agentId for preview/planning.
 */
export function getTurnSequence(
  agentCount: number,
  mode: DebateMode,
  totalTurns: number,
): Array<'user' | string> {
  const sequence: Array<'user' | string> = [];

  for (let i = 0; i < totalTurns; i++) {
    if (isUserTurn(i, mode, agentCount)) {
      sequence.push('user');
    } else {
      sequence.push(`agent_${i % agentCount}`);
    }
  }

  return sequence;
}
