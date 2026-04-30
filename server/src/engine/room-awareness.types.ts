/**
 * BY ONE AYO — Room Awareness Types
 * TypeScript types/interfaces for multi-agent room awareness system.
 */

// ── Room Context ──

export interface RoomContext {
  participants: Participant[];
  socialGraph: SocialRelation[];
  activeTopic: string;
  recentEvents: RoomEventSnapshot[];
}

export interface Participant {
  id: string;
  name: string;
  role: 'user' | 'agent';
  mode: 'ally' | 'neutral' | 'opponent';
  tension: number;
  isThinking: boolean;
}

export interface SocialRelation {
  source: string;
  target: string;
  type: 'ally' | 'neutral' | 'opponent';
  strength: number; // -100 to +100
}

// ── Room Events ──

export type RoomEventType =
  | 'agent_mention'
  | 'agent_reply'
  | 'ally_forming'
  | 'clash_between_agents'
  | 'coalition_signal'
  | 'silent_agreement'
  | 'intervention';

export interface RoomEventSnapshot {
  type: RoomEventType;
  agents: string[];
  turn: number;
  description?: string;
}

// ── Agent Message with Awareness ──

export interface AgentMessageWithAwareness {
  // Base AgentResponse fields
  message: string;
  emotion: string;
  targets: string[];
  argumentStrength: 'strong' | 'medium' | 'weak';
  raw: string;
  // Room awareness fields
  mentions?: string[];
  replyTo?: string;
  intent: 'support' | 'attack' | 'question' | 'neutral' | 'pivot';
}

// ── Concurrent Config ──

export interface ConcurrentConfig {
  maxSimultaneous: number;          // default: 2
  staggerDelay: [number, number];   // [min, max] ms — default: [300, 1500]
  collisionResolution: boolean;     // default: true
  mentionThreshold: number;         // probability 0-1 — default: 0.6
  replyProbability: number;         // probability 0-1 — default: 0.4
  maxSelfDiscussionTurns: number;   // default: 2
  mentionCooldown: number;          // ms — default: 5000
  reactionChainEnabled: boolean;    // enable agent-to-agent reply chains — default: true
  maxReactionChainDepth: number;    // max rounds of agent-to-agent replies — default: 3
  reactionProbability: number;      // probability a mentioned agent replies — default: 0.7
  reactionCooldownMs: number;       // ms between reaction chain turns — default: 1500
}

export const DEFAULT_CONCURRENT_CONFIG: ConcurrentConfig = {
  maxSimultaneous: 2,
  staggerDelay: [300, 1500],
  collisionResolution: true,
  mentionThreshold: 0.6,
  replyProbability: 0.4,
  maxSelfDiscussionTurns: 2,
  mentionCooldown: 5000,
  reactionChainEnabled: true,
  maxReactionChainDepth: 3,
  reactionProbability: 0.7,
  reactionCooldownMs: 1500,
};

// ── Room Awareness Events (emitted during processing) ──

export type RoomAwarenessEventType =
  | 'agent_thinking'
  | 'agent_mention'
  | 'clash_agents'
  | 'room_update'
  | 'coalition_signal'
  | 'ally_forming';

export interface RoomAwarenessEvent {
  type: RoomAwarenessEventType;
  data: Record<string, unknown>;
}
