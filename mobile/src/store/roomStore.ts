// ============================================================
// BY ONE AYO — Room Awareness Store
// Manages social graph, room events, and thinking indicators
// ============================================================

import { create } from 'zustand';
import type { SocialRelation, RoomEvent } from '../types';

interface RoomStore {
  // State
  socialGraph: SocialRelation[];
  roomEvents: RoomEvent[];
  thinkingAgents: string[];

  // Actions
  setSocialGraph: (graph: SocialRelation[]) => void;
  addRoomEvent: (event: RoomEvent) => void;
  setThinkingAgents: (agents: string[]) => void;
  addThinkingAgent: (agentName: string) => void;
  removeThinkingAgent: (agentName: string) => void;
  updateRelation: (source: string, target: string, strength: number) => void;
  resetRoom: () => void;
}

export const useRoomStore = create<RoomStore>((set) => ({
  socialGraph: [],
  roomEvents: [],
  thinkingAgents: [],

  setSocialGraph: (graph) => set({ socialGraph: graph }),

  addRoomEvent: (event) =>
    set((state) => ({
      roomEvents: [...state.roomEvents.slice(-49), event], // Keep last 50
    })),

  setThinkingAgents: (agents) => set({ thinkingAgents: agents }),

  addThinkingAgent: (agentName) =>
    set((state) => ({
      thinkingAgents: state.thinkingAgents.includes(agentName)
        ? state.thinkingAgents
        : [...state.thinkingAgents, agentName],
    })),

  removeThinkingAgent: (agentName) =>
    set((state) => ({
      thinkingAgents: state.thinkingAgents.filter((n) => n !== agentName),
    })),

  updateRelation: (source, target, strength) =>
    set((state) => ({
      socialGraph: state.socialGraph.map((r) => {
        const match =
          (r.source === source && r.target === target) ||
          (r.source === target && r.target === source);
        if (!match) return r;
        const type: SocialRelation['type'] =
          strength > 40 ? 'ally' : strength < -40 ? 'opponent' : 'neutral';
        return { ...r, strength, type };
      }),
    })),

  resetRoom: () => set({ socialGraph: [], roomEvents: [], thinkingAgents: [] }),
}));
