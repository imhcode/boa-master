// ============================================================
// BY ONE AYO — Debate Store (Enhanced)
// Zustand store for debate state management with persistence
// ============================================================

import { create } from 'zustand';
import type {
  AgentConfig,
  AgentState,
  DebateMessage,
  DebateResult,
  DebateSession,
  SessionState,
} from '../types';

// --- Helpers ---

function generateId(): string {
  // crypto.randomUUID not available in React Native
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function createAgentState(config: AgentConfig): AgentState {
  return {
    id: generateId(),
    name: config.name,
    tension: 0,
    alignment: 0,
    trust_to_user: 50,
    mode: 'neutral',
    aggressiveness: config.aggressiveness,
    patience: config.patience,
    influence_power: config.influence_power,
    style: config.style,
    hasUsedAutoAttack: false,
    hasUsedLastStand: false,
    cooldowns: {
      autoAttackUntil: 0,
    },
  };
}

// --- Store Interface ---

export interface DebateStoreState {
  // State
  messages: DebateMessage[];
  agents: AgentState[];
  session: SessionState;
  scores: DebateResult | null;
  isLoading: boolean;
  error: string | null;
  isConnected: boolean;

  // Actions
  addMessage: (message: DebateMessage) => void;
  updateAgent: (agentId: string, updates: Partial<AgentState>) => void;
  updateSession: (updates: Partial<SessionState>) => void;
  setScore: (score: DebateResult) => void;
  setError: (error: string | null) => void;
  clearDebate: () => void;
  setConnected: (connected: boolean) => void;
  setLoading: (loading: boolean) => void;
}

// --- Default Session State ---

const defaultSession: SessionState = {
  turn: 0,
  activeAgent: null,
  phase: 'idle',
  autoAttackCount: 0,
  lastStandCooldownUntil: 0,
  userImmunityUntil: 0,
  allyResponseEnabled: false,
};

// --- Store ---

export const useDebateStore = create<DebateStoreState>((set) => ({
  messages: [],
  agents: [],
  session: { ...defaultSession },
  scores: null,
  isLoading: false,
  error: null,
  isConnected: true,

  addMessage: (message) =>
    set((state) => ({
      messages: [...state.messages, message],
    })),

  updateAgent: (agentId, updates) =>
    set((state) => ({
      agents: state.agents.map((a) =>
        a.id === agentId ? { ...a, ...updates } : a,
      ),
    })),

  updateSession: (updates) =>
    set((state) => ({
      session: { ...state.session, ...updates },
    })),

  setScore: (score) =>
    set({ scores: score }),

  setError: (error) =>
    set({ error }),

  clearDebate: () =>
    set({
      messages: [],
      agents: [],
      session: { ...defaultSession },
      scores: null,
      isLoading: false,
      error: null,
    }),

  setConnected: (connected) =>
    set({ isConnected: connected }),

  setLoading: (loading) =>
    set({ isLoading: loading }),
}));
