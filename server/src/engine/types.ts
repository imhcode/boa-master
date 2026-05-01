/**
 * BY ONE AYO — Engine Types
 * Pure TypeScript types for the State Machine Engine
 */

import type {
  AgentState,
  AgentConfig,
  UserState,
  SessionState,
  TensionState,
  AlignmentState,
  HrState,
  SessionPhase,
  MessageType,
  MessageStrength,
  DebateMode,
  Debate,
  Turn,
  Coalition,
  AutoAttackTelegraph,
  AutoAttackImpact,
  LastStandEvent,
  UserActionDto,
} from '../types/debate.types';
import type { RoomAwarenessEvent } from './room-awareness.types';

// ── Engine-specific enums ──

export enum TensionEventType {
  ATTACKED = 'attacked',
  IGNORED = 'ignored',
  VALIDATED = 'validated',
  WIN_CLASH = 'win',
  LOSE_CLASH = 'lose_clash',
  COUNTER = 'counter',
  DEFEND = 'defend',
  CALM = 'calm',
  WALK_OUT = 'walk_out',
  COALITION_ATTACK = 'coalition_attack',
  AUTO_ATTACK = 'auto_attack',
  LAST_STAND = 'last_stand',
}

export enum AlignmentEventType {
  STRONG_ARGUMENT = 'strong_argument',
  WEAK_ARGUMENT = 'weak_argument',
  ATTACKED = 'attacked',
  VALIDATED = 'validated',
  INFLUENCE_ALLY = 'influence_ally',
  INFLUENCE_OPPONENT = 'influence_opponent',
  COALITION_BONUS = 'coalition_bonus',
}

// ── Engine input/output types ──

export interface InputMetrics {
  typingSpeed: number;       // chars per second (fast > 8)
  hesitations: number;       // long pauses count
  corrections: number;       // backspace/correction count
  timeSinceLastAction: number; // ms since user's last input
}

export interface TurnContext {
  mentions: string[];        // agent names mentioned in user's message
  currentMessage: string;
}

export interface ActionEvent {
  type: 'counter' | 'defend' | 'calm' | 'walk_out' | 'message';
  targetAgent?: string;
  messageStrength?: 'strong' | 'weak' | 'none';
  metrics?: InputMetrics;
  context?: TurnContext;
}

export interface TurnResult {
  type: 'normal' | 'auto_attack' | 'last_stand' | 'coalition' | 'ended';
  agent?: AgentState;
  agents?: AgentState[];          // updated agents array
  user?: UserState;
  session?: SessionState;
  events?: EngineEvent[];
  message?: string;               // LLM-generated message
  roomAwarenessEvents?: RoomAwarenessEvent[];  // inter-agent room events
}

/** Chunks yielded by processUserMessageStream */
export type StreamChunk =
  | { type: 'meta'; agent: AgentState }
  | { type: 'text'; chunk: string; agentName: string }
  | { type: 'agent_done'; agentName: string; message: string; agent: AgentState }
  | { type: 'reaction_chain_start'; depth: number; mentions: string[] }
  | { type: 'reaction_chain_end'; depth: number; totalExchanges: number }
  | { type: 'done'; result: TurnResult };

export type EngineEvent =
  | { type: 'tension_update'; agentId: string; old: number; new: number; state: TensionState }
  | { type: 'alignment_update'; agentId: string; old: number; new: number; state: AlignmentState }
  | { type: 'hr_update'; old: number; new: number; state: HrState }
  | { type: 'phase_change'; old: SessionPhase; new: SessionPhase }
  | { type: 'auto_attack_telegraph'; data: AutoAttackTelegraph }
  | { type: 'auto_attack'; data: AutoAttackImpact }
  | { type: 'auto_attack_aftermath'; data: { effects: string[] } }
  | { type: 'last_stand'; data: LastStandEvent }
  | { type: 'coalition'; data: Coalition }
  | { type: 'influence'; sourceId: string; targetId: string; delta: number };

// ── Engine config (tunable constants) ──

export interface EngineConfig {
  // Tension
  tensionDecayPerTurn: number;
  tensionImpactMap: Record<TensionEventType, number>;
  tensionThresholds: { calm: number; engaged: number; heated: number };
  tensionMultiplierByAggressiveness: boolean;

  // Alignment
  alignmentImpactMap: Record<AlignmentEventType, number>;
  alignmentThresholds: { opponent: number; ally: number };
  alignmentMultiplierByInfluence: boolean;

  // HR
  hrDecayPerTurn: number;
  hrMin: number;
  hrMax: number;
  hrThresholds: { normal: number; engaged: number; high: number };
  hrFastTypingDelta: number;
  hrLongPauseDelta: number;
  hrCorrectionsDelta: number;
  hrLongPauseThreshold: number;  // ms
  hrFastTypingThreshold: number; // chars/sec

  // Turn order
  maxTurns: number;
  userInactivityTimeout: number; // ms

  // Auto Attack
  autoAttackTensionThreshold: number;
  autoAttackTrustThreshold: number;
  autoAttackCooldown: number;    // ms
  autoAttackMaxPerAgent: number;
  autoAttackMaxPerDebate: number;
  autoAttackAftermathDuration: number; // ms
  autoAttackImmunityDuration: number;  // ms

  // Last Stand
  lastStandTensionThreshold: number;
  lastStandTrustThreshold: number;
  lastStandAlignmentThreshold: number;
  lastStandHrThreshold: number;
  lastStandCooldown: number;     // ms
  lastStandImmunityDuration: number;

  // Coalition
  coalitionAlignmentThreshold: number;
  coalitionMinAgents: number;

  // Influence
  influenceAllyDelta: number;
  influenceOpponentDelta: number;
}

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  tensionDecayPerTurn: 1,
  tensionImpactMap: {
    [TensionEventType.ATTACKED]: 20,
    [TensionEventType.IGNORED]: 15,
    [TensionEventType.VALIDATED]: -8,
    [TensionEventType.WIN_CLASH]: -5,
    [TensionEventType.LOSE_CLASH]: 15,
    [TensionEventType.COUNTER]: 12,
    [TensionEventType.DEFEND]: -5,
    [TensionEventType.CALM]: -10,
    [TensionEventType.WALK_OUT]: 0,
    [TensionEventType.COALITION_ATTACK]: 25,
    [TensionEventType.AUTO_ATTACK]: 30,
    [TensionEventType.LAST_STAND]: 35,
  },
  tensionThresholds: { calm: 30, engaged: 70, heated: 100 },
  tensionMultiplierByAggressiveness: true,

  alignmentImpactMap: {
    [AlignmentEventType.STRONG_ARGUMENT]: 10,
    [AlignmentEventType.WEAK_ARGUMENT]: -12,
    [AlignmentEventType.ATTACKED]: -15,
    [AlignmentEventType.VALIDATED]: 8,
    [AlignmentEventType.INFLUENCE_ALLY]: 8,
    [AlignmentEventType.INFLUENCE_OPPONENT]: -8,
    [AlignmentEventType.COALITION_BONUS]: -5,
  },
  alignmentThresholds: { opponent: -40, ally: 40 },
  alignmentMultiplierByInfluence: true,

  hrDecayPerTurn: 3,
  hrMin: 70,
  hrMax: 140,
  hrThresholds: { normal: 90, engaged: 110, high: 140 },
  hrFastTypingDelta: 5,
  hrLongPauseDelta: 8,
  hrCorrectionsDelta: 6,
  hrLongPauseThreshold: 5000,
  hrFastTypingThreshold: 8,

  maxTurns: 30,
  userInactivityTimeout: 30000,

  autoAttackTensionThreshold: 75,
  autoAttackTrustThreshold: 30,
  autoAttackCooldown: 30000,
  autoAttackMaxPerAgent: 1,
  autoAttackMaxPerDebate: 2,
  autoAttackAftermathDuration: 5000,
  autoAttackImmunityDuration: 5000,

  lastStandTensionThreshold: 98,
  lastStandTrustThreshold: 15,
  lastStandAlignmentThreshold: -90,
  lastStandHrThreshold: 105,
  lastStandCooldown: 60000,
  lastStandImmunityDuration: 8000,

  coalitionAlignmentThreshold: -50,
  coalitionMinAgents: 2,

  influenceAllyDelta: 8,
  influenceOpponentDelta: -8,
};

// ── Helpers ──

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function classifyTension(value: number, thresholds = DEFAULT_ENGINE_CONFIG.tensionThresholds): TensionState {
  if (value >= thresholds.engaged) return 'heated';
  if (value >= thresholds.calm) return 'engaged';
  return 'calm';
}

export function classifyAlignment(value: number, thresholds = DEFAULT_ENGINE_CONFIG.alignmentThresholds): AlignmentState {
  if (value > thresholds.ally) return 'ally';
  if (value < thresholds.opponent) return 'opponent';
  return 'neutral';
}

export function classifyHr(value: number, thresholds = DEFAULT_ENGINE_CONFIG.hrThresholds): HrState {
  if (value >= thresholds.high) return 'high';
  if (value >= thresholds.engaged) return 'engaged';
  return 'normal';
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
}
