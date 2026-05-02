// ============================================================
// BY ONE AYO — Brainstorm Store
// Manages brainstorm sessions, agents, turns, output, revisions
// ============================================================

import { create } from 'zustand';
import type {
  BrainstormAgent,
  BrainstormOutput,
  BrainstormRevision,
  BrainstormSession,
  BrainstormTurn,
  BrainstormPhase,
  BrainstormHistoryItem,
  Language,
} from '../types';

// --- Helpers ---

function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

// --- Store Interface ---

interface BrainstormStore {
  // State
  history: BrainstormHistoryItem[];
  currentSession: BrainstormSession | null;
  isStreaming: boolean;
  activeAgentName: string | null;
  streamingBuffer: string;

  // Session lifecycle
  initSession: (params: {
    id: string;
    idea: string;
    focus?: string;
    language: Language;
    agents: BrainstormAgent[];
    maxTurns: number;
  }) => void;
  loadSession: (session: BrainstormSession) => void;
  resetSession: () => void;

  // Turn management
  addUserTurn: (message: string) => void;
  addAgentTurn: (turn: Omit<BrainstormTurn, 'id' | 'timestamp'>) => void;
  addSynthesisTurn: (message: string) => void;

  // Streaming
  setActiveAgent: (name: string | null) => void;
  appendStreamingChunk: (chunk: string) => void;
  commitStreamingToTurn: (agentName: string, agentRole: string, message: string) => void;
  setStreaming: (streaming: boolean) => void;

  // Phase
  setPhase: (phase: BrainstormPhase) => void;
  incrementTurn: () => void;

  // Output & revision
  setOutput: (output: BrainstormOutput) => void;
  addRevision: (revision: BrainstormRevision) => void;
  updateOutputSection: (section: keyof BrainstormOutput, items: string[]) => void;

  // History
  setHistory: (items: BrainstormHistoryItem[]) => void;
  addToHistory: (item: BrainstormHistoryItem) => void;

  // Full state sync (from WS brainstorm:state event)
  syncState: (session: BrainstormSession) => void;
}

// --- Store ---

export const useBrainstormStore = create<BrainstormStore>((set, get) => ({
  history: [],
  currentSession: null,
  isStreaming: false,
  activeAgentName: null,
  streamingBuffer: '',

  initSession: ({ id, idea, focus, language, agents, maxTurns }) => {
    const session: BrainstormSession = {
      id,
      idea,
      focus,
      language,
      phase: 'opening',
      agents,
      turns: [],
      output: null,
      revisions: [],
      currentTurn: 0,
      maxTurns,
    };

    set({
      currentSession: session,
      isStreaming: false,
      activeAgentName: null,
      streamingBuffer: '',
    });
  },

  loadSession: (session) => {
    set({
      currentSession: session,
      isStreaming: false,
      activeAgentName: null,
      streamingBuffer: '',
    });
  },

  resetSession: () => {
    set({
      currentSession: null,
      isStreaming: false,
      activeAgentName: null,
      streamingBuffer: '',
    });
  },

  addUserTurn: (message) => {
    const turn: BrainstormTurn = {
      id: generateId(),
      role: 'user',
      message,
      phase: get().currentSession?.phase ?? 'discussion',
      timestamp: Date.now(),
    };

    set((state) => ({
      currentSession: state.currentSession
        ? {
            ...state.currentSession,
            turns: [...state.currentSession.turns, turn],
            currentTurn: state.currentSession.currentTurn + 1,
          }
        : null,
    }));
  },

  addAgentTurn: (turnData) => {
    const turn: BrainstormTurn = {
      id: generateId(),
      ...turnData,
      timestamp: Date.now(),
    };

    set((state) => ({
      currentSession: state.currentSession
        ? {
            ...state.currentSession,
            turns: [...state.currentSession.turns, turn],
            currentTurn: state.currentSession.currentTurn + 1,
          }
        : null,
    }));
  },

  addSynthesisTurn: (message) => {
    const turn: BrainstormTurn = {
      id: generateId(),
      role: 'synthesis',
      message,
      phase: 'synthesizing',
      timestamp: Date.now(),
    };

    set((state) => ({
      currentSession: state.currentSession
        ? {
            ...state.currentSession,
            turns: [...state.currentSession.turns, turn],
          }
        : null,
    }));
  },

  setActiveAgent: (name) => {
    set({ activeAgentName: name, streamingBuffer: '' });
  },

  appendStreamingChunk: (chunk) => {
    set((state) => ({
      streamingBuffer: state.streamingBuffer + chunk,
    }));
  },

  commitStreamingToTurn: (agentName, agentRole, message) => {
    const phase = get().currentSession?.phase ?? 'discussion';
    const turn: BrainstormTurn = {
      id: generateId(),
      role: 'agent',
      agentName,
      agentRole: agentRole as any,
      message,
      phase,
      timestamp: Date.now(),
    };

    set((state) => ({
      currentSession: state.currentSession
        ? {
            ...state.currentSession,
            turns: [...state.currentSession.turns, turn],
            currentTurn: state.currentSession.currentTurn + 1,
          }
        : null,
      // Keep activeAgentName so typing indicator persists during batch gap
      // It will be cleared by brainstorm:batch:done event
      streamingBuffer: '',
    }));
  },

  setStreaming: (streaming) => {
    set({ isStreaming: streaming });
  },

  setPhase: (phase) => {
    set((state) => ({
      currentSession: state.currentSession
        ? { ...state.currentSession, phase }
        : null,
    }));
  },

  incrementTurn: () => {
    set((state) => ({
      currentSession: state.currentSession
        ? {
            ...state.currentSession,
            currentTurn: state.currentSession.currentTurn + 1,
          }
        : null,
    }));
  },

  setOutput: (output) => {
    set((state) => ({
      currentSession: state.currentSession
        ? { ...state.currentSession, output }
        : null,
    }));
  },

  addRevision: (revision) => {
    set((state) => ({
      currentSession: state.currentSession
        ? {
            ...state.currentSession,
            revisions: [...state.currentSession.revisions, revision],
          }
        : null,
    }));
  },

  updateOutputSection: (section, items) => {
    set((state) => {
      if (!state.currentSession?.output) return state;
      return {
        currentSession: {
          ...state.currentSession,
          output: {
            ...state.currentSession.output,
            [section]: items,
          },
        },
      };
    });
  },

  setHistory: (items) => {
    set({ history: items });
  },

  addToHistory: (item) => {
    set((state) => ({
      history: [item, ...state.history],
    }));
  },

  syncState: (session) => {
    set({
      currentSession: session,
      isStreaming: false,
      activeAgentName: null,
      streamingBuffer: '',
    });
  },
}));
