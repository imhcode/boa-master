export type DebateMode = '1v1' | 'multi' | 'ally';

export type TensionState = 'calm' | 'engaged' | 'heated';
export type AlignmentState = 'ally' | 'neutral' | 'opponent';
export type HrState = 'normal' | 'engaged' | 'high';
export type SessionPhase =
  | 'idle'
  | 'agent_turn'
  | 'user_turn'
  | 'clash'
  | 'auto_attack'
  | 'last_stand'
  | 'end';

export type MessageType = 'attack' | 'defend' | 'support' | 'question' | 'neutral';
export type MessageStrength = 'low' | 'medium' | 'high' | 'critical';

export interface AgentConfig {
  name: string;
  aggressiveness: number;
  patience: number;
  influence_power: number;
  style: string;
  initialRole?: 'ally' | 'opponent';
}

export interface AgentState {
  id: string;
  name: string;
  tension: number;
  alignment: number;
  trust: number;
  mode: AlignmentState;
  config: AgentConfig;
  cooldowns: {
    autoAttackUntil: number;
  };
  hasUsedAutoAttack: boolean;
  hasUsedLastStand: boolean;
  wasAlly?: boolean;
}

export interface UserState {
  hr: number;
  hrState: HrState;
  lastInputAt: number;
  lastArgumentStrength: 'strong' | 'weak' | 'none';
}

export interface SessionState {
  turn: number;
  activeAgent: string | null;
  phase: SessionPhase;
  autoAttackCount: number;
  userImmunityUntil: number;
}

export interface Turn {
  id: string;
  debateId: string;
  role: string;
  message: string;
  type: MessageType;
  strength: MessageStrength;
  clash: boolean;
}

export interface Debate {
  id: string;
  idea: string;
  mode: DebateMode;
  agents: AgentState[];
  user: UserState;
  session: SessionState;
  turns: Turn[];
  status: 'active' | 'ended';
  createdAt: Date;
  endedAt?: Date;
}

export interface DebateScore {
  logic: number;
  defense: number;
  consistency: number;
  pressureHandling: number;
  xp: number;
}

export interface DebateResult {
  scores: DebateScore;
  insights: {
    strongestArgument: string | null;
    weakestArgument: string | null;
    emotionalSpike: string | null;
  };
  highlights: Turn[];
}

export interface Coalition {
  event: 'coalition';
  agents: string[];
}

export interface AutoAttackTelegraph {
  event: 'auto_attack_telegraph';
  agent: string;
  phase: 'dramatic_pause';
  duration: number;
  effects: string[];
  countdown: boolean;
}

export interface AutoAttackImpact {
  event: 'auto_attack';
  agent: string;
  type: 'logic_nuke' | 'reality_check' | 'emotional_strike' | 'coalition_ultimatum';
  strength: 'critical';
  effects: string[];
  duration: number;
  message: string;
}

export interface LastStandEvent {
  event:
    | 'last_stand_silence'
    | 'last_stand_the_stand'
    | 'last_stand_eruption'
    | 'last_stand_dust';
  agent: string;
  phase: 'silence' | 'stand' | 'eruption' | 'dust';
  duration: number;
  effects: string[];
  message?: string;
}

export interface StartDebateDto {
  idea: string;
  agents: string[];
  mode?: DebateMode;
}

export interface UserActionDto {
  type: 'counter' | 'defend' | 'calm' | 'walk_out';
  targetAgent?: string;
}

export interface TensionEvent {
  type: 'attacked' | 'ignored' | 'validated' | 'win';
}

export interface AlignmentEvent {
  type:
    | 'strong_argument'
    | 'weak_argument'
    | 'attacked'
    | 'validated';
}
