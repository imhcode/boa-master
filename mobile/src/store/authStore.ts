// ============================================================
// BY ONE AYO — Auth Store
// Full auth state management with Zustand + AsyncStorage persistence
// ============================================================

import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient, setToken } from '../utils/api';

// ─── Types ──────────────────────────────────────────────────

export interface UserProfile {
  id: string;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  avatarEmoji: string | null;
  role: 'guest' | 'user';
  isGuest: boolean;
  isVerified: boolean;
  isPremium: boolean;
  authProvider: string;
  xp: number;
  level: number;
  debatesCount: number;
}

interface AuthState {
  token: string | null;
  user: UserProfile | null;
  isAuthenticated: boolean;
  isChecking: boolean;

  // Actions
  setAuth: (token: string, user: UserProfile) => Promise<void>;
  setAuthFromToken: (token: string) => Promise<void>;
  logout: () => Promise<void>;
  setChecking: (value: boolean) => void;
  updateProfile: (partial: Partial<UserProfile>) => void;
  hydrate: () => Promise<void>;
}

// ─── Helpers ────────────────────────────────────────────────

interface MeResponse {
  id: string;
  displayName: string;
  email: string | null;
  role: 'guest' | 'user';
  isVerified: boolean;
  isPremium: boolean;
  authProvider: string;
  totalXP: number;
  level: number;
  debatesCount: number;
  avatarEmoji: string | null;
  createdAt: string;
}

function mapProfileFromMe(data: MeResponse): UserProfile {
  return {
    id: data.id,
    displayName: data.displayName,
    email: data.email,
    avatarUrl: null,
    avatarEmoji: data.avatarEmoji ?? null,
    role: data.role,
    isGuest: data.role === 'guest',
    isVerified: data.isVerified,
    isPremium: data.isPremium,
    authProvider: data.authProvider,
    xp: data.totalXP,
    level: data.level,
    debatesCount: data.debatesCount,
  };
}

// ─── Store ──────────────────────────────────────────────────

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  user: null,
  isAuthenticated: false,
  isChecking: true,

  setAuth: async (token, user) => {
    setToken(token);
    await AsyncStorage.setItem('auth_token', token);
    set({ token, user, isAuthenticated: true, isChecking: false });
  },

  setAuthFromToken: async (token) => {
    setToken(token);
    await AsyncStorage.setItem('auth_token', token);

    try {
      const { data } = await apiClient.get<MeResponse>('/auth/me', { timeout: 8000 });
      const profile = mapProfileFromMe(data);
      set({ token, user: profile, isAuthenticated: true, isChecking: false });
    } catch {
      // Token invalid — clean up
      setToken(null);
      await AsyncStorage.removeItem('auth_token');
      set({ token: null, user: null, isAuthenticated: false, isChecking: false });
      throw new Error('Failed to fetch profile');
    }
  },

  logout: async () => {
    setToken(null);
    await AsyncStorage.removeItem('auth_token');
    set({ token: null, user: null, isAuthenticated: false, isChecking: false });
  },

  setChecking: (value) => set({ isChecking: value }),

  updateProfile: (partial) => {
    const current = get().user;
    if (current) {
      set({ user: { ...current, ...partial } });
    }
  },

  hydrate: async () => {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) {
        set({ isChecking: false });
        return;
      }

      setToken(token);

      const { data } = await apiClient.get<MeResponse>('/auth/me', { timeout: 5000 });
      const profile = mapProfileFromMe(data);

      set({
        token,
        user: profile,
        isAuthenticated: true,
        isChecking: false,
      });
    } catch (err) {
      // Only clear auth if server explicitly rejects the token (401)
      // Don't clear on network errors, timeouts, or server errors
      const isAuthRejection =
        err instanceof Error && (
          err.message.includes('401') ||
          err.message.includes('Unauthorized')
        );
      if (isAuthRejection) {
        setToken(null);
        await AsyncStorage.removeItem('auth_token');
      }
      set({ token: null, user: null, isAuthenticated: false, isChecking: false });
    }
  },
}));
