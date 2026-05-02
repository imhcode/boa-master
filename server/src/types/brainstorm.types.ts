/**
 * BY ONE AYO — Brainstorm Types
 * Type definitions for the brainstorm mode (collaborative multi-agent ideation).
 */

// ─── Phase ──────────────────────────────────────────────────────────

export type BrainstormPhase =
  | 'idle'           //belum mulai
  | 'opening'        //agent pertama membuka diskusi
  | 'discussion'     //agent saling build
  | 'synthesizing'   //AI merangkum jadi output
  | 'revision'       //user minta revisi
  | 'done';          //brainstorm selesai

// ─── Agent Role ─────────────────────────────────────────────────────

export type BrainstormAgentRole =
  | 'facilitator'    //memandu diskusi, menjaga flow
  | 'builder'        //expand ide, tambah detail
  | 'challenger'     //challenge ide, cari kelemahan
  | 'innovator';     //propose ide kreatif, pivot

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
  agents: string[];           //persona keys
  focus?: string;             //optional: fokus tertentu
  language?: 'id' | 'en';
  customRoles?: Record<string, BrainstormAgentRole>; //optional: override role per persona
}

export interface BrainstormMessageDto {
  type: 'continue' | 'reply' | 'revise' | 'end';
  text?: string;              //untuk reply
  revision?: {
    section: BrainstormOutputSection;
    instruction: string;
  };
}

// ─── Agent ─────────────────────────────────────────────────────────

export interface BrainstormAgent {
  id: string;                 //persona key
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
  autoContinueCount: number;  //berapa kali auto-continue berturut
  maxAutoContinue: number;    //max 3 berturut tanpa user input
  createdAt: Date;
}

// ─── Turn ──────────────────────────────────────────────────────────

export interface BrainstormTurn {
  id: string;
  role: 'user' | 'agent' | 'system' | 'synthesis' | 'revision';
  agentName?: string;
  agentRole?: BrainstormAgentRole;
  content: string;
  mentions?: string[];        //agent yang di-mention
  replyTo?: string;           //turn id yang di-reply
  metadata?: Record<string, unknown>;
  createdAt: Date;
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
};
