/**
 * BY ONE AYO — Room Context Builder
 * Builds RoomContext snapshots from current engine state and formats them for prompts.
 */

import type { AgentState, UserState, SessionState } from '../types/debate.types';
import type { MessageHistoryItem } from './prompts';
import type {
  RoomContext,
  Participant,
  SocialRelation,
  RoomEventSnapshot,
} from './room-awareness.types';
import { classifyRelation } from './social-graph';

// ── Build Room Context ──

/**
 * Build a RoomContext from the current engine state.
 *
 * - Converts AgentState[] → Participant[] (mode mapped from alignment via classifyRelation)
 * - Includes user as a participant with role 'user'
 * - Takes last 5 recent events
 * - Includes the provided social graph
 */
export function buildRoomContext(
  agents: AgentState[],
  user: UserState,
  session: SessionState,
  topic: string,
  _messages: MessageHistoryItem[],
  socialGraph: SocialRelation[],
  recentEvents: RoomEventSnapshot[],
): RoomContext {
  // Convert agents to participants
  const agentParticipants: Participant[] = agents.map((agent) => ({
    id: agent.id,
    name: agent.name,
    role: 'agent' as const,
    mode: classifyRelation(agent.alignment),
    tension: agent.tension,
    isThinking: false,
  }));

  // User participant — derive mode from average agent-to-user relation
  const userRelations = socialGraph.filter((r) => r.target === 'user' || r.source === 'user');
  const userMode = userRelations.length > 0
    ? classifyRelation(
        Math.round(
          userRelations.reduce((sum, r) => sum + r.strength, 0) / userRelations.length,
        ),
      )
    : 'neutral';

  const userParticipant: Participant = {
    id: 'user',
    name: 'User',
    role: 'user',
    mode: userMode,
    tension: user.hr, // HR as proxy for user tension display
    isThinking: false,
  };

  // Last 5 events
  const lastEvents = recentEvents.slice(-5);

  return {
    participants: [userParticipant, ...agentParticipants],
    socialGraph,
    activeTopic: topic,
    recentEvents: lastEvents,
  };
}

// ── Format for Prompt ──

/**
 * Format the RoomContext as a text block suitable for injection into a system prompt.
 *
 * Example output:
 * ```
 * ROOM CONTEXT:
 * - Participants: User (neutral), Skeptic (opponent, ⚔️🔥72), CEO (opponent, ⚔️🔥65), Supportive Friend (ally, 🤝🔥45)
 * - Last event: Skeptic attacked User's market sizing argument
 * - Social: Skeptic↔CEO share opponent alignment, Supportive Friend supports User
 *
 * You MAY mention other participants by name using @name.
 * You MAY reply to specific arguments using [reply_to: agent_name].
 * ```
 */
export function formatRoomContextForPrompt(ctx: RoomContext): string {
  const { participants, socialGraph, recentEvents } = ctx;

  // ── Participants line ──
  const participantStr = participants
    .map((p) => {
      const emoji = p.mode === 'ally' ? '🤝' : p.mode === 'opponent' ? '⚔️' : '';
      const tensionStr = p.role === 'agent' && p.tension > 0 ? `🔥${p.tension}` : '';
      const modeStr = p.mode !== 'neutral' ? p.mode : 'neutral';
      const extras = [emoji, tensionStr].filter(Boolean).join('');
      return `${p.name} (${modeStr}${extras ? ', ' + extras : ''})`;
    })
    .join(', ');

  // ── Last event line ──
  const lastEvent = recentEvents.length > 0
    ? recentEvents[recentEvents.length - 1]
    : null;
  const lastEventStr = lastEvent
    ? lastEvent.description || `${lastEvent.type} between ${lastEvent.agents.join(' and ')}`
    : 'No recent events';

  // ── Social graph summary ──
  const socialLines: string[] = [];

  // Agent-to-agent relations with non-neutral type
  const agentRelations = socialGraph.filter(
    (r) => r.source !== 'user' && r.target !== 'user' && r.type !== 'neutral',
  );
  if (agentRelations.length > 0) {
    const groups = new Map<string, string[]>();
    for (const rel of agentRelations) {
      const key = rel.type;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(`${rel.source}↔${rel.target}`);
    }
    for (const [type, pairs] of groups) {
      socialLines.push(`${type} pairs: ${pairs.join(', ')}`);
    }
  }

  // Agent-to-user relations
  const userRelations = socialGraph.filter(
    (r) => r.source === 'user' || r.target === 'user',
  );
  const allies = userRelations.filter((r) => r.type === 'ally');
  const opponents = userRelations.filter((r) => r.type === 'opponent');

  if (allies.length > 0) {
    const names = allies.map((r) => r.source === 'user' ? r.target : r.source);
    socialLines.push(`Supports User: ${names.join(', ')}`);
  }
  if (opponents.length > 0) {
    const names = opponents.map((r) => r.source === 'user' ? r.target : r.source);
    socialLines.push(`Opposes User: ${names.join(', ')}`);
  }

  const socialStr = socialLines.length > 0 ? socialLines.join('; ') : 'All relations neutral';

  // ── Assemble ──
  const lines = [
    'ROOM CONTEXT:',
    `- Participants: ${participantStr}`,
    `- Last event: ${lastEventStr}`,
    `- Social: ${socialStr}`,
    '',
    'You MAY mention other participants by name using @name.',
    'You MAY reply to specific arguments using [reply_to: agent_name].',
  ];

  return lines.join('\n');
}
