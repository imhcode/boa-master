// ============================================================
// BY ONE AYO — Debate Store
// Manages debate sessions, agents, turns, and session lifecycle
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

interface DebateStore {
  // State
  debates: DebateSession[];
  currentDebate: DebateSession | null;
  agents: AgentState[];
  turns: DebateMessage[];
  sessionState: SessionState;
  isStreaming: boolean;

  // Actions
  startDebate: (idea: string, agentConfigs: AgentConfig[]) => void;
  addTurn: (turn: DebateMessage) => void;
  updateAgentState: (agentId: string, updates: Partial<AgentState>) => void;
  updateSessionState: (updates: Partial<SessionState>) => void;
  setStreaming: (streaming: boolean) => void;
  endDebate: (result: DebateResult) => void;
  resetDebate: () => void;
}

// --- Default Session State ---

const defaultSessionState: SessionState = {
  turn: 0,
  activeAgent: null,
  phase: 'idle',
  autoAttackCount: 0,
  lastStandCooldownUntil: 0,
  userImmunityUntil: 0,
  allyResponseEnabled: false,
};

// --- Store ---

export const useDebateStore = create<DebateStore>((set) => ({
  debates: [],
  currentDebate: null,
  agents: [],
  turns: [],
  sessionState: { ...defaultSessionState },
  isStreaming: false,

  startDebate: (idea, agentConfigs) => {
    const agents = agentConfigs.map(createAgentState);

    const session: DebateSession = {
      id: generateId(),
      idea,
      agents: [...agents],
      turns: [],
      sessionState: { ...defaultSessionState, phase: 'agent_turn' },
      status: 'active',
      createdAt: Date.now(),
    };

    set({
      currentDebate: session,
      agents,
      turns: [],
      sessionState: { ...defaultSessionState, phase: 'agent_turn' },
      isStreaming: false,
    });
  },

  addTurn: (turn) => {
    set((state) => ({
      turns: [...state.turns, turn],
      currentDebate: state.currentDebate
        ? {
            ...state.currentDebate,
            turns: [...state.currentDebate.turns, turn],
          }
        : null,
    }));
  },

  updateAgentState: (agentId, updates) => {
    set((state) => {
      const agents = state.agents.map((a) =>
        a.id === agentId ? { ...a, ...updates } : a,
      );

      const currentDebate = state.currentDebate
        ? {
            ...state.currentDebate,
            agents: agents,
          }
        : null;

      return { agents, currentDebate };
    });
  },

  updateSessionState: (updates) => {
    set((state) => {
      const sessionState = { ...state.sessionState, ...updates };

      const currentDebate = state.currentDebate
        ? {
            ...state.currentDebate,
            sessionState,
          }
        : null;

      return { sessionState, currentDebate };
    });
  },

  setStreaming: (streaming) => {
    set({ isStreaming: streaming });
  },

  endDebate: (result) => {
    set((state) => {
      const finalized = state.currentDebate
        ? {
            ...state.currentDebate,
            status: 'ended' as const,
            endedAt: Date.now(),
            result,
          }
        : null;

      const debates = finalized
        ? [...state.debates, finalized]
        : state.debates;

      return {
        currentDebate: null,
        debates,
        agents: [],
        turns: [],
        sessionState: { ...defaultSessionState },
        isStreaming: false,
      };
    });
  },

  resetDebate: () => {
    set({
      currentDebate: null,
      agents: [],
      turns: [],
      sessionState: { ...defaultSessionState },
      isStreaming: false,
    });
  },
}));
