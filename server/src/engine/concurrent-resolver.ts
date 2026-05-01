/**
 * BY ONE AYO — Concurrent Resolver
 * Pure functions for selecting concurrent agents, resolving response collisions,
 * and adding mention links based on social graph dynamics.
 */

import type { AgentState } from '../types/debate.types';
import type { AgentMessageWithAwareness, ConcurrentConfig, RoomContext } from './room-awareness.types';
import type { SocialRelation } from './room-awareness.types';
import { DEFAULT_CONCURRENT_CONFIG } from './room-awareness.types';
import { getRelation } from './social-graph';

// ── Select Concurrent Agents ──

/**
 * Select which agents should respond concurrently to a given turn.
 *
 * Rules:
 *  - Primary agent is always included.
 *  - Mentioned agents (in recent messages) get priority.
 *  - High tension agents (>70) are likely to react.
 *  - Low tension allies (<30) may stay silent.
 *  - Respects maxSimultaneous limit.
 *  - If selfDiscussionTurns >= maxSelfDiscussionTurns, return only [primaryAgent].
 */
export function selectConcurrentAgents(
  primaryAgent: AgentState,
  allAgents: AgentState[],
  context: RoomContext,
  config: ConcurrentConfig = DEFAULT_CONCURRENT_CONFIG,
  selfDiscussionTurns: number = 0,
): AgentState[] {
  // If self-discussion limit reached, only primary agent responds
  if (selfDiscussionTurns >= config.maxSelfDiscussionTurns) {
    return [primaryAgent];
  }

  // Only consider non-primary agents
  const candidates = allAgents.filter(a => a.id !== primaryAgent.id);
  const scored: { agent: AgentState; score: number }[] = [];

  for (const candidate of candidates) {
    let score = 0;

    // Mentioned agents get priority — check recent messages for mentions
    const recentMsgText = context.recentEvents
      .map(e => e.description ?? '')
      .join(' ')
      .toLowerCase();
    if (recentMsgText.includes(candidate.name.toLowerCase())) {
      score += 50;
    }

    // High tension agents (>70) likely to react
    if (candidate.tension > 70) {
      score += 30 + (candidate.tension - 70);
    }

    // Low tension allies (<30) may stay silent
    if (candidate.tension < 30) {
      const relation = getRelation(context.socialGraph, candidate.id, primaryAgent.id);
      if (relation && relation.type === 'ally') {
        score -= 20;
      }
    }

    // Opponents are more likely to chime in
    const relation = getRelation(context.socialGraph, candidate.id, primaryAgent.id);
    if (relation && relation.type === 'opponent') {
      score += 15;
    }

    scored.push({ agent: candidate, score });
  }

  // Sort by score descending and take top candidates
  scored.sort((a, b) => b.score - a.score);

  // Only include candidates with positive score (or top 1 if none positive)
  const selected = scored.filter(s => s.score > 0).slice(0, config.maxSimultaneous - 1);

  return [primaryAgent, ...selected.map(s => s.agent)];
}

// ── Resolve Collisions ──

/**
 * Resolve collisions between concurrent agent responses.
 *
 * - If two responses share >60% of significant words (>4 chars), merge with "[Agreed] " prefix.
 * - If responses have opposing intents on the same target, mark as clash.
 */
export function resolveCollisions(
  responses: AgentMessageWithAwareness[],
  config: ConcurrentConfig = DEFAULT_CONCURRENT_CONFIG,
): {
  responses: AgentMessageWithAwareness[];
  clashes: { agent1: string; agent2: string; topic: string }[];
} {
  if (!config.collisionResolution || responses.length <= 1) {
    return { responses, clashes: [] };
  }

  const clashes: { agent1: string; agent2: string; topic: string }[] = [];
  const result: AgentMessageWithAwareness[] = [];
  const merged = new Set<number>();

  for (let i = 0; i < responses.length; i++) {
    if (merged.has(i)) continue;

    for (let j = i + 1; j < responses.length; j++) {
      if (merged.has(j)) continue;

      const wordsI = extractSignificantWords(responses[i].message);
      const wordsJ = extractSignificantWords(responses[j].message);

      if (wordsI.size === 0 && wordsJ.size === 0) continue;

      // Compute overlap
      const overlap = computeOverlap(wordsI, wordsJ);

      // Check for opposing intents on same target
      const hasOpposingIntents =
        (responses[i].intent === 'support' && responses[j].intent === 'attack') ||
        (responses[i].intent === 'attack' && responses[j].intent === 'support');
      const sharesTarget =
        responses[i].targets.length > 0 &&
        responses[j].targets.length > 0 &&
        responses[i].targets.some(t => responses[j].targets.includes(t));

      if (hasOpposingIntents && sharesTarget) {
        // Mark as clash
        const commonTarget = responses[i].targets.find(t => responses[j].targets.includes(t)) ?? 'unknown';
        clashes.push({
          agent1: responses[i].mentions?.[0] ?? `Agent${i}`,
          agent2: responses[j].mentions?.[0] ?? `Agent${j}`,
          topic: commonTarget,
        });
      }

      if (overlap > 0.6 && overlap < 1.0) {
        // Merge: prefix the second response with "[Agreed] "
        responses[j] = {
          ...responses[j],
          message: `[Agreed] ${responses[j].message}`,
        };
        merged.add(j);
      }
    }

    result.push(responses[i]);
  }

  // Add any non-merged responses
  for (let i = 0; i < responses.length; i++) {
    if (!merged.has(i) && !result.includes(responses[i])) {
      result.push(responses[i]);
    }
  }

  return { responses: result, clashes };
}

// ── Add Mention Links ──

/**
 * With probability `mentionThreshold`, add a mention to a random ally or opponent
 * from the social graph. Respects cooldownMap to avoid spam.
 */
export function addMentionLinks(
  response: AgentMessageWithAwareness,
  socialGraph: SocialRelation[],
  config: ConcurrentConfig = DEFAULT_CONCURRENT_CONFIG,
  cooldownMap: Map<string, number> = new Map(),
  sourceAgentName?: string,
): AgentMessageWithAwareness {
  // If response already has mentions, don't add more
  if (response.mentions && response.mentions.length > 0) {
    return response;
  }

  // If the LLM already wrote @name in the message text, skip adding more mentions
  if (/@\w+/.test(response.message)) {
    return response;
  }

  // Probabilistic check
  if (Math.random() > config.mentionThreshold) {
    return response;
  }

  // Get potential targets from social graph (non-user, non-self relations)
  const targets = socialGraph
    .filter(r => r.source !== 'user' && r.target !== 'user' && r.type !== 'neutral')
    .map(r => {
      // Pick the other side as the target
      // We don't know which is the source agent, so just use both
      return [r.source, r.target];
    })
    .flat()
    .filter((v, i, arr) => arr.indexOf(v) === i); // deduplicate

  if (targets.length === 0) {
    return response;
  }

  // Shuffle and try to find one not on cooldown
  const shuffled = targets.sort(() => Math.random() - 0.5);
  const now = Date.now();

  for (const target of shuffled) {
    const cooldownKey = `${sourceAgentName ?? 'agent'}-${target}`;
    const lastMention = cooldownMap.get(cooldownKey);

    if (lastMention === undefined || now - lastMention >= config.mentionCooldown) {
      // Update cooldown
      cooldownMap.set(cooldownKey, now);

      // Add mention
      return {
        ...response,
        mentions: [target],
        message: `@${target} ${response.message}`,
      };
    }
  }

  // All on cooldown
  return response;
}

// ── Helpers ──

/**
 * Extract significant words (length > 4) from text, lowercased.
 */
function extractSignificantWords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 4);
  return new Set(words);
}

/**
 * Compute Jaccard-like overlap ratio between two word sets.
 */
function computeOverlap(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 && setB.size === 0) return 0;

  let intersection = 0;
  for (const word of setA) {
    if (setB.has(word)) intersection++;
  }

  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
