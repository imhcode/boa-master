// ============================================================
// BY ONE AYO — Core Type Definitions
// ============================================================

// --- Agent Types ---

export interface AgentConfig {
  name: string;
  aggressiveness: number;
  patience: number;
  influence_power: number;
  style: 'strategic' | 'aggressive' | 'calm' | 'analytical' | 'emotional';
}

export type AgentMode = 'ally' | 'neutral' | 'opponent';

export interface AgentState {
  id: string;
  name: string;
  tension: number;       // 0-100
  alignment: number;     // -100 to +100
  trust_to_user: number; // 0-100
  mode: AgentMode;
  aggressiveness: number;
  patience: number;
  influence_power: number;
  style: string;
  hasUsedAutoAttack: boolean;
  hasUsedLastStand: boolean;
  cooldowns: {
    autoAttackUntil: number;
  };
}

// --- Debate Types ---

export type MessageRole = 'user' | 'agent' | 'system';
export type MessageType = 'attack' | 'defend' | 'calm' | 'counter' | 'walk_out' | 'normal';
export type MessageStrength = 'low' | 'medium' | 'high' | 'critical';

export interface DebateMessage {
  id: string;
  role: MessageRole;
  agentName?: string;
  message: string;
  type: MessageType;
  strength: MessageStrength;
  clash: boolean;
  timestamp: number;
  mentions?: string[];
  replyTo?: string;
  intent?: 'support' | 'attack' | 'question' | 'neutral' | 'pivot';
}

export type SessionPhase =
  | 'idle'
  | 'agent_turn'
  | 'user_turn'
  | 'clash'
  | 'last_stand'
  | 'end';

export interface SessionState {
  turn: number;
  activeAgent: string | null;
  phase: SessionPhase;
  autoAttackCount: number;
  lastStandCooldownUntil: number;
  userImmunityUntil: number;
  allyResponseEnabled: boolean;
}

export interface DebateSession {
  id: string;
  idea: string;
  agents: AgentState[];
  turns: DebateMessage[];
  sessionState: SessionState;
  status: 'active' | 'ended';
  createdAt: number;
  endedAt?: number;
  result?: DebateResult;
}

export interface DebateResult {
  logic: number;
  defense: number;
  consistency: number;
  xp: number;
  insight: {
    strongestArgument: string;
    weakestArgument: string;
    emotionalSpike: number;
  };
  highlights: string[];
}

// --- User Types ---

export type HRState = 'normal' | 'engaged' | 'high';

export interface InputMetrics {
  fastTyping: boolean;
  longPause: boolean;
  corrections: boolean;
}

export interface UserState {
  hr: number;          // simulated heart rate (70-140)
  hrState: HRState;
  lastInputAt: number;
  isPremium: boolean;
}

// --- UI Types ---

export type Theme = 'dark' | 'light';
export type Language = 'id' | 'en';

export type OverlayType =
  | 'none'
  | 'clash'
  | 'auto_attack'
  | 'last_stand'
  | 'coalition';

// --- User Action Types ---

export type UserAction = 'counter' | 'defend' | 'calm' | 'walk_out';

// --- API Types ---

export interface StartDebateRequest {
  idea: string;
  agents: string[];
  language?: Language;
}

export interface StartDebateResponse {
  id: string;
  idea: string;
  agents: AgentState[];
  status: string;
}

export interface DebateHistoryItem {
  id: string;
  idea: string;
  createdAt: string;
  scores: DebateResult | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avgScore: number;
  longestSurvive: number;
  mostAllyCreated: number;
}

export interface SubmitScoreRequest {
  logic: number;
  defense: number;
  consistency: number;
  xp?: number;
}

// --- WebSocket Event Payloads ---

export interface TurnEvent {
  agent: string;
  message: string;
  type: MessageType;
  strength: MessageStrength;
  clash: boolean;
}

export interface TensionUpdateEvent {
  agent: string;
  tension: number;
  state: 'calm' | 'engaged' | 'heated';
}

export interface AlignmentUpdateEvent {
  agent: string;
  alignment: number;
  mode: AgentMode;
}

export interface AutoAttackTelegraphEvent {
  agent: string;
  phase: string;
  duration: number;
  effects: string[];
  countdown: boolean;
}

export interface AutoAttackEvent {
  agent: string;
  type: string;
  strength: 'critical';
  effects: string[];
  message: string;
  duration: number;
}

export interface AutoAttackAftermathEvent {
  effects: string[];
}

export interface CoalitionEvent {
  agents: string[];
}

export interface LastStandPhaseEvent {
  agent?: string;
  phase: string;
  duration: number;
  effects: string[];
  message?: string;
  special_action?: {
    name: string;
    description: string;
    duration: number;
    bonus: string;
    penalty: string;
  };
}

// --- LLM Types ---

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMConfig {
  primary: string;
  fallback1: string;
  fallback2: string;
  apiKey: string;
  baseUrl: string;
  maxTokensPerSession: number;
  timeoutMs: number;
}

// --- Room Awareness Types ---

export interface SocialRelation {
  source: string;
  target: string;
  type: 'ally' | 'neutral' | 'opponent';
  strength: number;
}

export interface RoomEvent {
  type: string;
  agents: string[];
  turn: number;
  description?: string;
}

export interface Participant {
  id: string;
  name: string;
  role: 'user' | 'agent';
  mode: 'ally' | 'neutral' | 'opponent';
  tension: number;
  isThinking: boolean;
}

export interface RoomContext {
  participants: Participant[];
  socialGraph: SocialRelation[];
  activeTopic: string;
  recentEvents: RoomEvent[];
}

// --- Room Awareness WS Event Payloads ---

export interface AgentThinkingEvent {
  agents: string[];
}

export interface AgentMentionEvent {
  source: string;
  target: string;
  message: string;
}

export interface ClashAgentsEvent {
  agent1: string;
  agent2: string;
  topic: string;
}

export interface RoomUpdateEvent {
  participants: Participant[];
  socialGraph: SocialRelation[];
}

// ============================================================
// Brainstorm Types
// ============================================================

export type BrainstormPhase =
  | 'idle'
  | 'setup'
  | 'opening'
  | 'exploration'
  | 'pattern_recognition'
  | 'development'
  | 'discussion'
  | 'synthesizing'
  | 'revision'
  | 'ended'
  | 'done';

export type BrainstormAgentRole = 'facilitator' | 'builder' | 'challenger' | 'innovator';

export type BrainstormApproach = 'ai-recommended' | 'user-selected' | 'random' | 'progressive';

export type BrainstormDomain = 'ux' | 'technical' | 'business' | 'edge_cases' | 'social_impact' | 'physics' | 'emotional' | 'strategic';

export type BrainstormTechniqueCategory = 'collaborative' | 'creative' | 'deep' | 'structured' | 'theatrical' | 'wild' | 'introspective' | 'biomimetic' | 'quantum' | 'cultural';

export interface BrainstormTechnique {
  id: string;
  name: string;
  category: BrainstormTechniqueCategory;
  description: string;
  facilitationPrompts: string[];
  isDefault?: boolean;
}

export interface BrainstormAgent {
  id: string;
  name: string;
  role: BrainstormAgentRole;
  config: {
    aggressiveness: number;
    patience: number;
    influence_power: number;
    style: string;
  };
}

// --- Output (BMAD) ---

export interface BrainstormOutput {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  risks: string[];
  suggestions: string[];
  unansweredQuestions: string[];
  nextSteps: string[];
}

// Legacy output shape for pre-BMAD sessions
export interface BrainstormLegacyOutput {
  coreIdea: string[];
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  risks: string[];
  nextSteps: string[];
}

export type BrainstormOutputSection = keyof BrainstormOutput;

export interface BrainstormThematicCluster {
  theme: string;
  ideas: string[];
  connections: string[];
}

export interface BrainstormEnhancedOutput extends BrainstormOutput {
  thematicClusters: BrainstormThematicCluster[];
  topIdeas: string[];
  quickWins: string[];
  breakthroughs: string[];
  actionPlans: Array<{
    idea: string;
    nextSteps: string[];
    timeline: string;
    priority: 'high' | 'medium' | 'low';
  }>;
  techniquesUsed: string[];
  totalIdeasGenerated: number;
  domainDistribution: Partial<Record<BrainstormDomain, number>>;
}

export interface BrainstormRevision {
  section: BrainstormOutputSection;
  instruction: string;
  original: string[];
  revised: string[];
  timestamp: number;
}

export interface BrainstormTurn {
  id: string;
  role: 'user' | 'agent' | 'system' | 'synthesis' | 'revision';
  agentName?: string;
  agentRole?: BrainstormAgentRole;
  message: string;
  phase: BrainstormPhase;
  timestamp: number;
  techniqueId?: string;
  domain?: BrainstormDomain;
  isCoachingQuestion?: boolean;
  isStreaming?: boolean;
}

export interface BrainstormSession {
  id: string;
  idea: string;
  focus?: string;
  language: Language;
  phase: BrainstormPhase;
  agents: BrainstormAgent[];
  turns: BrainstormTurn[];
  output: BrainstormOutput | null;
  revisions: BrainstormRevision[];
  currentTurn: number;
  maxTurns: number;
  approach?: BrainstormApproach;
  selectedTechniques?: BrainstormTechnique[];
  currentTechniqueIndex?: number;
  ideaCount?: number;
  ideaDomains?: BrainstormDomain[];
  coachingCycle?: number;
  isBmadMode?: boolean;
}

export interface BrainstormHistoryItem {
  id: string;
  idea: string;
  createdAt: string;
  phase: string;
  agentCount: number;
  hasOutput: boolean;
}

// --- Brainstorm API Types ---

export interface StartBrainstormRequest {
  idea: string;
  agents?: string[];
  focus?: string;
  language?: Language;
  approach?: BrainstormApproach;
  selectedTechniques?: string[];
}

export interface StartBrainstormResponse {
  id: string;
  idea: string;
  agents: BrainstormAgent[];
  status: string;
  phase: BrainstormPhase;
  maxTurns: number;
  approach?: BrainstormApproach;
  selectedTechniques: BrainstormTechnique[];
  currentTechniqueIndex: number;
}

// --- Brainstorm WebSocket Events ---

export interface BrainstormStateEvent {
  id: string;
  idea: string;
  focus?: string;
  language: string;
  phase: BrainstormPhase;
  agents: BrainstormAgent[];
  turns: BrainstormTurn[];
  output: BrainstormOutput | null;
  revisions: BrainstormRevision[];
  currentTurn: number;
  maxTurns: number;
  approach?: BrainstormApproach;
  selectedTechniques?: BrainstormTechnique[];
  currentTechniqueIndex?: number;
  ideaCount?: number;
  isBmadMode?: boolean;
}

export interface BrainstormAgentSpeakingEvent {
  brainstormId: string;
  agentName: string;
  agentRole: BrainstormAgentRole;
}

export interface BrainstormAgentChunkEvent {
  brainstormId: string;
  agentName: string;
  chunk: string;
}

export interface BrainstormAgentDoneEvent {
  brainstormId: string;
  agentName: string;
  agentRole: BrainstormAgentRole;
  message: string;
}

export interface BrainstormPhaseChangeEvent {
  brainstormId: string;
  oldPhase: BrainstormPhase;
  newPhase: BrainstormPhase;
}

export interface BrainstormSynthesisEvent {
  brainstormId: string;
  output: BrainstormOutput;
}

export interface BrainstormRevisionEvent {
  brainstormId: string;
  revision: BrainstormRevision;
}

export interface BrainstormEndedEvent {
  brainstormId: string;
  output: BrainstormOutput | null;
  revisions: BrainstormRevision[];
}

export interface BrainstormTechniqueChangeEvent {
  brainstormId: string;
  technique: BrainstormTechnique;
  techniqueIndex: number;
  reason: string;
}
