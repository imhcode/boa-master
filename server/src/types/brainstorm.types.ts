/**
 * BY ONE AYO — Brainstorm Types (BMAD-Inspired)
 * Type definitions for the brainstorm mode with technique library,
 * anti-bias protocol, and progressive phase flow.
 */

// ─── Phase ──────────────────────────────────────────────────────────

export type BrainstormPhase =
  | 'idle'               // belum mulai
  | 'setup'              // technique selection (NEW - BMAD)
  | 'opening'            // agent pertama membuka diskusi
  | 'exploration'        // divergent thinking with techniques (NEW - BMAD)
  | 'pattern_recognition' // AI clusters ideas, finds themes (NEW - BMAD)
  | 'development'        // refine top ideas with depth (NEW - BMAD)
  | 'discussion'         // agent saling build (legacy - kept for backward compat)
  | 'synthesizing'       // AI merangkum jadi output
  | 'revision'           // user minta revisi
  | 'done';              // brainstorm selesai

// ─── Agent Role ─────────────────────────────────────────────────────

export type BrainstormAgentRole =
  | 'facilitator'    // memandu diskusi, menjaga flow
  | 'builder'        // expand ide, tambah detail
  | 'challenger'     // challenge ide, cari kelemahan
  | 'innovator';     // propose ide kreatif, pivot

// ─── Brainstorm Approach (NEW - BMAD) ──────────────────────────────

export type BrainstormApproach =
  | 'ai-recommended'  // AI analyzes topic, suggests techniques
  | 'user-selected'   // user browses and picks techniques
  | 'random'          // surprise techniques from different categories
  | 'progressive';    // structured flow: divergent → pattern → convergent → action

// ─── Brainstorm Domain (NEW - BMAD Anti-Bias) ─────────────────────

export type BrainstormDomain =
  | 'ux'
  | 'technical'
  | 'business'
  | 'edge_cases'
  | 'social_impact'
  | 'physics'
  | 'emotional'
  | 'strategic';

export const BRAINSTORM_DOMAINS: BrainstormDomain[] = [
  'ux', 'technical', 'business', 'edge_cases',
  'social_impact', 'physics', 'emotional', 'strategic',
];

// ─── Technique (NEW - BMAD) ────────────────────────────────────────

export type BrainstormTechniqueCategory =
  | 'collaborative'
  | 'creative'
  | 'deep'
  | 'structured'
  | 'theatrical'
  | 'wild'
  | 'introspective'
  | 'biomimetic'
  | 'quantum'
  | 'cultural';

export interface BrainstormTechnique {
  id: string;
  name: string;
  category: BrainstormTechniqueCategory;
  description: string;
  facilitationPrompts: string[];
  isDefault?: boolean;  // included in top 20 starter set
}

// ─── Output ────────────────────────────────────────────────────────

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

export type BrainstormOutputSection = keyof BrainstormOutput;

// ─── Enhanced Output (NEW - BMAD) ──────────────────────────────────

export interface BrainstormThematicCluster {
  theme: string;
  ideas: string[];
  connections: string[];  // how ideas in this cluster relate
}

export interface BrainstormEnhancedOutput extends BrainstormOutput {
  thematicClusters: BrainstormThematicCluster[];
  topIdeas: string[];          // top 3 high-impact ideas
  quickWins: string[];         // easy-to-implement opportunities
  breakthroughs: string[];     // novel/unexpected concepts
  actionPlans: Array<{
    idea: string;
    nextSteps: string[];
    timeline: string;          // e.g. "1-2 weeks", "1 month"
    priority: 'high' | 'medium' | 'low';
  }>;
  techniquesUsed: string[];    // technique names that were applied
  totalIdeasGenerated: number;
  domainDistribution: Partial<Record<BrainstormDomain, number>>;
}

// ─── Revision ──────────────────────────────────────────────────────

export interface BrainstormRevision {
  section: BrainstormOutputSection;
  instruction: string;
  original: string[];
  revised: string[];
  createdAt: Date;
}

// ─── DTOs ──────────────────────────────────────────────────────────

export interface StartBrainstormDto {
  idea: string;
  agents?: string[];           // optional — defaults to architect/skeptic/visionary
  focus?: string;              // optional: fokus tertentu
  language?: 'id' | 'en';
  customRoles?: Record<string, BrainstormAgentRole>;
  approach?: BrainstormApproach;           // NEW - BMAD
  selectedTechniques?: string[];           // NEW - BMAD: technique IDs
}

export interface BrainstormMessageDto {
  type: 'continue' | 'reply' | 'revise' | 'end' | 'next_technique';  // added next_technique
  text?: string;
  revision?: {
    section: BrainstormOutputSection;
    instruction: string;
  };
}

// ─── Agent ─────────────────────────────────────────────────────────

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

// ─── Session State ─────────────────────────────────────────────────

export interface BrainstormSession {
  id: string;
  idea: string;
  focus?: string;
  language: 'id' | 'en';
  phase: BrainstormPhase;
  agents: BrainstormAgent[];
  turns: BrainstormTurn[];
  output: BrainstormOutput | null;
  revisions: BrainstormRevision[];
  currentTurn: number;
  maxTurns: number;
  autoContinueCount: number;
  maxAutoContinue: number;
  createdAt: Date;
  // BMAD additions
  approach?: BrainstormApproach;
  selectedTechniques: BrainstormTechnique[];
  currentTechniqueIndex: number;
  ideaCount: number;
  ideaDomains: BrainstormDomain[];  // track domain per idea for anti-bias
  coachingCycle: number;            // track coaching depth within a technique
  isBmadMode: boolean;              // true if approach/techniques set
}

// ─── Turn ──────────────────────────────────────────────────────────

export interface BrainstormTurn {
  id: string;
  role: 'user' | 'agent' | 'system' | 'synthesis' | 'revision';
  agentName?: string;
  agentRole?: BrainstormAgentRole;
  content: string;
  mentions?: string[];
  replyTo?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  // BMAD additions
  techniqueId?: string;     // which technique was active
  domain?: BrainstormDomain; // anti-bias domain tag
  isCoachingQuestion?: boolean;
}

// ─── API Responses ─────────────────────────────────────────────────

export interface BrainstormStartResponse {
  id: string;
  idea: string;
  focus?: string;
  language: 'id' | 'en';
  agents: BrainstormAgent[];
  phase: BrainstormPhase;
  maxTurns: number;
  // BMAD additions
  approach?: BrainstormApproach;
  selectedTechniques: BrainstormTechnique[];
  currentTechniqueIndex: number;
}

export interface BrainstormStateResponse {
  session: BrainstormSession;
}

export interface BrainstormHistoryItem {
  id: string;
  idea: string;
  phase: BrainstormPhase;
  agentCount: number;
  output: BrainstormOutput | null;
  createdAt: Date;
  finishedAt: Date | null;
}

// ─── Persona Role Mapping ──────────────────────────────────────────

export const BRAINSTORM_PERSONA_ROLE_MAP: Record<string, BrainstormAgentRole> = {
  'ceo': 'facilitator',
  'product-manager': 'builder',
  'pm': 'builder',
  'marketer': 'builder',
  'skeptic': 'challenger',
  'investor': 'challenger',
  'cynic': 'challenger',
  'realist': 'challenger',
  'developer': 'innovator',
  'hacker': 'innovator',
  'ai-researcher': 'innovator',
  'optimist': 'builder',
  'guru': 'facilitator',
  'aktivis': 'builder',
  'presiden': 'facilitator',
  'petani': 'builder',
  'future-you': 'innovator',
  'harsh-critic': 'challenger',
  'supportive-friend': 'builder',
  // Default brainstorm agents
  'the-architect': 'facilitator',
  'the-skeptic': 'challenger',
  'the-visionary': 'innovator',
};
