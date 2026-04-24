// ============================================================
// BY ONE AYO — User Store
// Manages user state, heart rate simulation, XP, and achievements
// ============================================================

import { create } from 'zustand';
import type { HRState, InputMetrics, UserState } from '../types';

// --- Helpers ---

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function deriveHRState(hr: number): HRState {
  if (hr > 110) return 'high';
  if (hr > 90) return 'engaged';
  return 'normal';
}

// --- Store Interface ---

interface UserStore {
  // State
  userState: UserState;
  xp: number;
  totalDebates: number;
  achievements: string[];

  // Actions
  updateHR: (metrics: InputMetrics) => void;
  resetHR: () => void;
  addXP: (amount: number) => void;
  addAchievement: (id: string) => void;
  setPremium: (isPremium: boolean) => void;
  incrementDebates: () => void;
}

// --- Default User State ---

const defaultUserState: UserState = {
  hr: 75,
  hrState: 'normal',
  lastInputAt: 0,
  isPremium: false,
};

// --- Store ---

export const useUserStore = create<UserStore>((set) => ({
  userState: { ...defaultUserState },
  xp: 0,
  totalDebates: 0,
  achievements: [],

  updateHR: (metrics) => {
    set((state) => {
      let delta = 0;

      if (metrics.fastTyping) delta += 5;
      if (metrics.longPause) delta += 8;
      if (metrics.corrections) delta += 6;

      // Natural decay
      const hr = clamp(state.userState.hr + delta - 3, 70, 140);
      const hrState = deriveHRState(hr);

      return {
        userState: {
          ...state.userState,
          hr,
          hrState,
          lastInputAt: Date.now(),
        },
      };
    });
  },

  resetHR: () => {
    set((state) => ({
      userState: {
        ...state.userState,
        hr: 75,
        hrState: 'normal',
      },
    }));
  },

  addXP: (amount) => {
    set((state) => ({
      xp: state.xp + amount,
    }));
  },

  addAchievement: (id) => {
    set((state) => {
      if (state.achievements.includes(id)) return state;
      return { achievements: [...state.achievements, id] };
    });
  },

  setPremium: (isPremium) => {
    set((state) => ({
      userState: { ...state.userState, isPremium },
    }));
  },

  incrementDebates: () => {
    set((state) => ({
      totalDebates: state.totalDebates + 1,
    }));
  },
}));
