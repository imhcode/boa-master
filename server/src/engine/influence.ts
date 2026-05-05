/**
 * BY ONE AYO — Influence, Alliance & Coalition System
 * Agent → Agent influence, coalition attacks, alliance tracking.
 * Pure functions — no side effects, return new objects.
 */

import { clamp, classifyAlignment } from './types';
import type { AgentState, UserState, Coalition, HrState } from '../types/debate.types';
import type { EngineConfig, EngineEvent } from './types';

// ── Influence Event (for analytics) ──

export interface InfluenceEvent {
  source: string;
  target: string;
  delta: number;
  turn: number;
  type: string;
}

// ── Agent → Agent Influence (Section 32.7) ──

/**
 * Apply influence from source agent to target agent.
 * Ally source pushes target toward ally, opponent pushes toward opponent.
 * Returns new alignment and mode (does NOT return full AgentState).
 */
export function influenceAgent(
  source: AgentState,
  target: AgentState,
  config: EngineConfig,
): { alignment: number; mode: string } {
  const power = source.config.influence_power ?? 1;

  const delta = source.mode === 'ally'
    ? power * config.influenceAllyDelta
    : power * config.influenceOpponentDelta;

  const newAlignment = clamp(target.alignment + delta, -100, 100);
  const mode = classifyAlignment(newAlignment, config.alignmentThresholds);

  return { alignment: newAlignment, mode };
}

/**
 * Apply influence from one source agent to all other agents.
 * Returns a new array with updated agents.
 */
export function applyInfluenceToAll(
  source: AgentState,
  agents: AgentState[],
  config: EngineConfig,
): AgentState[] {
  return agents.map(agent => {
    if (agent.id === source.id) return agent;

    const result = influenceAgent(source, agent, config);

    return {
      ...agent,
      alignment: result.alignment,
      mode: result.mode as AgentState['mode'],
    };
  });
}

/**
 * Apply mutual influence: every agent influences every other agent.
 * Returns a new array with all agents updated.
 */
export function applyMutualInfluence(
  agents: AgentState[],
  config: EngineConfig,
): AgentState[] {
  return agents.map(agent => {
    let updated = agent;

    for (const other of agents) {
      if (other.id === agent.id) continue;
      const result = influenceAgent(other, updated, config);
      updated = {
        ...updated,
        alignment: result.alignment,
        mode: result.mode as AgentState['mode'],
      };
    }

    return updated;
  });
}

// ── Coalition System (Section 3.10, 32.7) ──

/**
 * Check if a coalition has formed among opponent agents.
 * Coalition triggers when 2+ agents have alignment below threshold.
 * Ally agents CANNOT join a coalition against the user.
 */
export function checkCoalition(
  agents: AgentState[],
  config: EngineConfig,
): Coalition | null {
  const opponents = agents.filter(
    a => a.alignment < config.coalitionAlignmentThreshold
      && a.mode !== 'ally'    // allies cannot coalition against user
      && !a.wasAlly,           // former allies also excluded from coalition
  );

  if (opponents.length >= config.coalitionMinAgents) {
    return {
      event: 'coalition',
      agents: opponents.map(a => a.name),
    };
  }

  return null;
}

/**
 * Apply coalition attack effects to agents and user.
 * Coalition members get alignment bonus (more negative),
 * non-coalition agents get pressured, user HR spikes.
 */
export function applyCoalitionAttack(
  coalition: Coalition,
  agents: AgentState[],
  user: UserState,
  config: EngineConfig,
): { agents: AgentState[]; user: UserState; events: EngineEvent[] } {
  const events: EngineEvent[] = [];
  const coalitionNames = new Set(coalition.agents);

  // Coalition agents get alignment bonus (more negative = stronger opponent)
  const updatedAgents = agents.map(agent => {
    const isCoalitionMember = coalitionNames.has(agent.name);

    if (isCoalitionMember) {
      const newAlignment = clamp(
        agent.alignment + config.alignmentImpactMap.coalition_bonus,
        -100,
        100,
      );
      const mode = classifyAlignment(newAlignment, config.alignmentThresholds);

      events.push({
        type: 'alignment_update',
        agentId: agent.id,
        old: agent.alignment,
        new: newAlignment,
        state: mode,
      });

      return {
        ...agent,
        alignment: newAlignment,
        mode: mode as AgentState['mode'],
      };
    }

    // Non-coalition agents get pressure (tension spike)
    const newTension = clamp(
      agent.tension + config.tensionImpactMap.coalition_attack * (agent.config.aggressiveness ?? 0.5),
      0,
      100,
    );

    events.push({
      type: 'tension_update',
      agentId: agent.id,
      old: agent.tension,
      new: newTension,
      state: classifyAlignment(newTension, { opponent: 0, ally: 100 }) as 'calm' | 'engaged' | 'heated',
    });

    return { ...agent, tension: newTension };
  });

  // User HR spikes
  const hrDelta = 10;
  const oldHr = user.hr;
  const newHr = clamp(oldHr + hrDelta, config.hrMin, config.hrMax);

  const hrState: HrState = newHr >= config.hrThresholds.high
    ? 'high'
    : newHr >= config.hrThresholds.engaged
      ? 'engaged'
      : 'normal';

  if (newHr !== oldHr) {
    events.push({
      type: 'hr_update',
      old: oldHr,
      new: newHr,
      state: hrState,
    });
  }

  const updatedUser: UserState = {
    ...user,
    hr: newHr,
    hrState,
  };

  return { agents: updatedAgents, user: updatedUser, events };
}

// ── Alliance Tracking ──

export function getAllies(agents: AgentState[]): AgentState[] {
  return agents.filter(a => a.mode === 'ally');
}

export function getOpponents(agents: AgentState[]): AgentState[] {
  return agents.filter(a => a.mode === 'opponent');
}

export function getNeutrals(agents: AgentState[]): AgentState[] {
  return agents.filter(a => a.mode === 'neutral');
}

/**
 * Classify the relationship between two agents.
 */
export function getAgentRelationship(
  source: AgentState,
  target: AgentState,
): 'ally' | 'opponent' | 'neutral' {
  if (target.alignment > 40) return 'ally';
  if (target.alignment < -40) return 'opponent';
  return 'neutral';
}

/**
 * Calculate overall balance score: -100 (all opponents) to +100 (all allies).
 * Useful for difficulty balancing.
 */
export function getBalanceScore(agents: AgentState[]): number {
  if (agents.length === 0) return 0;

  const sum = agents.reduce((acc, a) => acc + a.alignment, 0);
  return Math.round(sum / agents.length);
}

// ── Influence History (analytics stub) ──

/**
 * Track an influence event for analytics.
 * No-op for now — will be connected to analytics pipeline later.
 */
export function trackInfluenceEvent(_event: InfluenceEvent): void {
  // Analytics stub — will be connected to PostHog/Sentry later
}
