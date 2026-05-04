// ============================================================
// BY ONE AYO — User Store
// Manages user state, heart rate simulation, XP, and achievements
// ============================================================

import { create } from 'zustand';
import type { HRState, InputMetrics, UserState } from '../types';
import apiClient from '../utils/api';
import { getOrCreateDeviceId } from '../utils/deviceId';

// --- Helpers ---

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function deriveHRState(hr: number): HRState {
  if (hr > 110) return 'high';
  if (hr > 90) return 'engaged';
  return 'normal';
}

// --- Stats from server ---

export interface UserStats {
  totalDebates: number;
  wins: number;
  losses: number;
  winRate: number;
  avgScore: number;
  bestScore: number;
  totalXP: number;
  level: number;
  currentLevelXP: number;
  nextLevelXP: number;
  levelProgress: number;
  recentGrades: string[];
}

// --- Store Interface ---

interface UserStore {
  // State
  userState: UserState;
  xp: number;
  totalDebates: number;
  wins: number;
  winRate: number;
  level: number;
  achievements: string[];
  isLoadingStats: boolean;

  // Actions
  updateHR: (metrics: InputMetrics) => void;
  resetHR: () => void;
  addXP: (amount: number) => void;
  addAchievement: (id: string) => void;
  setPremium: (isPremium: boolean) => void;
  incrementDebates: () => void;
  fetchStats: () => Promise<void>;
}

// --- Default User State ---

const defaultUserState: UserState = {
  hr: 75,
  hrState: 'normal',
  lastInputAt: 0,
  isPremium: false,
};

// --- Store ---

export const useUserStore = create<UserStore>((set, get) => ({
  userState: { ...defaultUserState },
  xp: 0,
  totalDebates: 0,
  wins: 0,
  winRate: 0,
  level: 1,
  achievements: [],
  isLoadingStats: false,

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

  fetchStats: async () => {
    // Prevent duplicate fetches
    if (get().isLoadingStats) return;
    set({ isLoadingStats: true });

    try {
      const deviceId = await getOrCreateDeviceId();
      const { data } = await apiClient.get<UserStats>(
        `/debate/stats?device_id=${encodeURIComponent(deviceId)}`,
        { timeout: 8000 },
      );

      set({
        xp: data.totalXP ?? 0,
        totalDebates: data.totalDebates ?? 0,
        wins: data.wins ?? 0,
        winRate: data.winRate ?? 0,
        level: data.level ?? 1,
        isLoadingStats: false,
      });
    } catch {
      // Silently fail — stats are non-critical
      set({ isLoadingStats: false });
    }
  },
}));
