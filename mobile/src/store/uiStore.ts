// ============================================================
// BY ONE AYO — UI Store
// Manages theme, settings, and overlay / animation state
// ============================================================

import { create, type StoreApi } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OverlayType, Theme, Language } from '../types';

// --- Store Interface ---

interface UIStore {
  // State
  theme: Theme;
  language: Language;
  soundEnabled: boolean;
  hapticEnabled: boolean;
  showTutorial: boolean;
  activeOverlay: OverlayType;
  overlayPhase: string | null;

  // Actions
  toggleTheme: () => void;
  setLanguage: (lang: Language) => void;
  toggleSound: () => void;
  toggleHaptic: () => void;
  dismissTutorial: () => void;
  showOverlay: (type: OverlayType, phase?: string) => void;
  hideOverlay: () => void;
  setOverlayPhase: (phase: string) => void;
}

// Keys to persist
const PERSIST_KEY = 'by-one-ayo:ui';
const PERSIST_FIELDS: (keyof UIStore)[] = [
  'theme',
  'language',
  'soundEnabled',
  'hapticEnabled',
  'showTutorial',
];

// --- Hydrate from AsyncStorage ---

async function loadPersistedState(): Promise<Partial<UIStore>> {
  try {
    const raw = await AsyncStorage.getItem(PERSIST_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function savePersistedState(state: UIStore) {
  const toSave: Partial<UIStore> = {};
  for (const key of PERSIST_FIELDS) {
    toSave[key] = state[key] as never;
  }
  AsyncStorage.setItem(PERSIST_KEY, JSON.stringify(toSave)).catch(() => {});
}

// --- Store ---

export const useUIStore = create<UIStore>((set, get, api) => ({
  theme: 'dark',
  language: 'id',
  soundEnabled: true,
  hapticEnabled: true,
  showTutorial: true,
  activeOverlay: 'none',
  overlayPhase: null,

  toggleTheme: () => {
    set((state) => ({
      theme: state.theme === 'dark' ? 'light' : 'dark',
    }));
  },

  setLanguage: (lang: Language) => {
    set({ language: lang });
  },

  toggleSound: () => {
    set((state) => ({ soundEnabled: !state.soundEnabled }));
  },

  toggleHaptic: () => {
    set((state) => ({ hapticEnabled: !state.hapticEnabled }));
  },

  dismissTutorial: () => {
    set({ showTutorial: false });
  },

  showOverlay: (type, phase) => {
    set({ activeOverlay: type, overlayPhase: phase });
  },

  hideOverlay: () => {
    set({ activeOverlay: 'none', overlayPhase: undefined });
  },

  setOverlayPhase: (phase) => {
    set({ overlayPhase: phase });
  },
}));

// Subscribe to state changes → persist
useUIStore.subscribe((state) => {
  savePersistedState(state);
});

// Hydrate on load
loadPersistedState().then((persisted) => {
  if (Object.keys(persisted).length > 0) {
    useUIStore.setState(persisted);
  }
});
