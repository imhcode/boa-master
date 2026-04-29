/**
 * BY ONE AYO — Social Graph Manager
 * Pure functions for managing agent-to-agent and agent-to-user social relations.
 * All functions are PURE — no side effects, no input mutation.
 */

import type { AgentState } from '../types/debate.types';
import type { SocialRelation, RoomEventSnapshot } from './room-awareness.types';

// ── Classification ──

/**
 * Classify a relation based on its strength value.
 *   >40  → ally
 *  <-40  → opponent
 *  else  → neutral
 */
export function classifyRelation(strength: number): 'ally' | 'neutral' | 'opponent' {
  if (strength > 40) return 'ally';
  if (strength < -40) return 'opponent';
  return 'neutral';
}

// ── Query ──

/**
 * Find a relation between source and target (unordered lookup — checks both directions).
 */
export function getRelation(
  graph: SocialRelation[],
  source: string,
  target: string,
): SocialRelation | undefined {
  return graph.find(
    (r) =>
      (r.source === source && r.target === target) ||
      (r.source === target && r.target === source),
  );
}

// ── Mutations (pure — return new array) ──

/**
 * Boost a relation between source and target by `amount` (positive).
 * Clamps strength to 100 and re-classifies the type.
 * Returns a NEW array; does not mutate input.
 */
export function boostRelation(
  graph: SocialRelation[],
  source: string,
  target: string,
  amount: number,
): SocialRelation[] {
  return graph.map((r) => {
    const matches =
      (r.source === source && r.target === target) ||
      (r.source === target && r.target === source);
    if (!matches) return r;
    const newStrength = Math.min(100, r.strength + amount);
    return { ...r, strength: newStrength, type: classifyRelation(newStrength) };
  });
}

/**
 * Damage a relation between source and target by `amount` (negative / magnitude).
 * Clamps strength to -100 and re-classifies the type.
 * Returns a NEW array; does not mutate input.
 */
export function damageRelation(
  graph: SocialRelation[],
  source: string,
  target: string,
  amount: number,
): SocialRelation[] {
  return graph.map((r) => {
    const matches =
      (r.source === source && r.target === target) ||
      (r.source === target && r.target === source);
    if (!matches) return r;
    const newStrength = Math.max(-100, r.strength + amount);
    return { ...r, strength: newStrength, type: classifyRelation(newStrength) };
  });
}

// ── Initialization ──

/**
 * Create neutral (strength: 0) relations between all agent pairs.
 * Also creates agent→user relations for each agent.
 */
export function createInitialRelations(agents: AgentState[]): SocialRelation[] {
  const relations: SocialRelation[] = [];

  // Agent-to-agent pairs
  for (let i = 0; i < agents.length; i++) {
    for (let j = i + 1; j < agents.length; j++) {
      relations.push({
        source: agents[i].id,
        target: agents[j].id,
        type: 'neutral',
        strength: 0,
      });
    }
  }

  // Agent-to-user relations
  for (const agent of agents) {
    relations.push({
      source: agent.id,
      target: 'user',
      type: 'neutral',
      strength: 0,
    });
  }

  return relations;
}

// ── Event-driven updates ──

/**
 * Update the social graph based on a room event snapshot.
 *
 * Rules:
 *   - agent_mention: boost +5 (support) or damage -8 (attack) between source[0]→target[1]
 *   - ally_forming:   mutual boost +10 both ways between agents[0]↔agents[1]
 *   - coalition_signal: damage each agent's relation to user by -5
 *   - clash_between_agents: damage relation between agents[0]↔agents[1] by -10
 */
export function updateSocialGraph(
  graph: SocialRelation[],
  event: RoomEventSnapshot,
): SocialRelation[] {
  let updated = [...graph];
  const { type, agents } = event;

  switch (type) {
    case 'agent_mention': {
      // agents[0] mentions agents[1]
      // We can't directly know intent from the snapshot, so we check description
      // for a keyword hint. Default: slight boost (neutral mention).
      const desc = (event.description || '').toLowerCase();
      if (desc.includes('attack') || desc.includes('critici')) {
        if (agents.length >= 2) {
          updated = damageRelation(updated, agents[0], agents[1], -8);
        }
      } else if (desc.includes('support') || desc.includes('agre')) {
        if (agents.length >= 2) {
          updated = boostRelation(updated, agents[0], agents[1], 5);
        }
      } else {
        // Neutral mention — small boost
        if (agents.length >= 2) {
          updated = boostRelation(updated, agents[0], agents[1], 2);
        }
      }
      break;
    }

    case 'ally_forming': {
      // Mutual boost +10 between the first two agents
      if (agents.length >= 2) {
        updated = boostRelation(updated, agents[0], agents[1], 10);
        updated = boostRelation(updated, agents[1], agents[0], 10);
      }
      break;
    }

    case 'coalition_signal': {
      // Each agent's relation to user gets damaged
      for (const agentId of agents) {
        updated = damageRelation(updated, agentId, 'user', -5);
      }
      break;
    }

    case 'clash_between_agents': {
      // Agents clash — damage relation between first two
      if (agents.length >= 2) {
        updated = damageRelation(updated, agents[0], agents[1], -10);
      }
      break;
    }

    case 'agent_reply': {
      // Reply — small positive signal
      if (agents.length >= 2) {
        updated = boostRelation(updated, agents[0], agents[1], 3);
      }
      break;
    }

    case 'silent_agreement': {
      // Silent agreement — mild mutual boost
      if (agents.length >= 2) {
        updated = boostRelation(updated, agents[0], agents[1], 4);
        updated = boostRelation(updated, agents[1], agents[0], 4);
      }
      break;
    }

    case 'intervention': {
      // Intervention — context-dependent; default slight boost to user relations
      for (const agentId of agents) {
        updated = boostRelation(updated, agentId, 'user', 3);
      }
      break;
    }
  }

  return updated;
}
