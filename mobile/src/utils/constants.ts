// BY ONE AYO — Core Constants
// Central configuration values for the debate engine

// ─── API & WebSocket ─────────────────────────────────────────────────────────

/** Base URL for the REST API */
export const API_BASE_URL: string =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000';

/** WebSocket URL for real-time debate events */
export const WS_URL: string =
  process.env.EXPO_PUBLIC_WS_URL ?? 'ws://localhost:3000';

// ─── Debate Limits ──────────────────────────────────────────────────────────

/** Maximum number of turns per debate session */
export const MAX_TURNS: number = 12;

/** Minimum number of turns per debate session */
export const MIN_TURNS: number = 8;

/** Maximum LLM tokens allowed per debate session (cost guard) */
export const MAX_TOKENS_PER_SESSION: number = 150000;

// ─── User Idle Timers ────────────────────────────────────────────────────────

/** Milliseconds of user inactivity before showing a hint */
export const USER_IDLE_HINT_MS: number = 15000;

/** Milliseconds of user inactivity before AI auto-continues */
export const USER_IDLE_AUTO_CONTINUE_MS: number = 30000;

// ─── Combat Cooldowns ───────────────────────────────────────────────────────

/** Cooldown after an auto attack before another can trigger */
export const AUTO_ATTACK_COOLDOWN_MS: number = 30000;

/** Cooldown after a last stand before another can trigger */
export const LAST_STAND_COOLDOWN_MS: number = 60000;

// ─── Tension System ──────────────────────────────────────────────────────────

/** Per-turn tension decay applied after each update */
export const TENSION_DECAY: number = 3;

/** Tension thresholds that determine agent state */
export const TENSION_THRESHOLDS: {
  calm: number;
  engaged: number;
  heated: number;
} = {
  calm: 30,
  engaged: 70,
  heated: 100,
};

// ─── Alignment System ────────────────────────────────────────────────────────

/** Alignment thresholds that determine agent alliance mode */
export const ALIGNMENT_THRESHOLDS: {
  ally: number;
  opponent: number;
} = {
  ally: 40,
  opponent: -40,
};

// ─── Heart Rate System ───────────────────────────────────────────────────────

/** Simulated heart rate thresholds that determine user state */
export const HR_THRESHOLDS: {
  normal: number;
  engaged: number;
} = {
  normal: 90,
  engaged: 110,
};

// ─── Event Impacts (Tension) ─────────────────────────────────────────────────

/** Impact values applied to tension on specific debate events */
export const EVENT_IMPACTS: {
  attacked: number;
  ignored: number;
  validated: number;
  winClash: number;
} = {
  attacked: 15,
  ignored: 10,
  validated: -8,
  winClash: -5,
};

// ─── Event Impacts (Alignment) ───────────────────────────────────────────────

/** Impact values applied to alignment on specific debate events */
export const ALIGNMENT_IMPACTS: {
  strongArgument: number;
  weakArgument: number;
  attacked: number;
  validated: number;
} = {
  strongArgument: 10,
  weakArgument: -12,
  attacked: -15,
  validated: 8,
};

// ─── Rate Limiting ───────────────────────────────────────────────────────────

/** Number of free debates allowed per day for non-premium users */
export const FREE_DEBATES_PER_DAY: number = 5;

// ─── Streaming ───────────────────────────────────────────────────────────────

/** Debounce delay (ms) before sending a streaming request after user input */
export const STREAM_DEBOUNCE_MS: number = 1200;
