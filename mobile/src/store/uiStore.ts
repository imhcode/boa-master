// ============================================================
// BY ONE AYO — UI Store
// Manages theme, settings, and overlay / animation state
// ============================================================

import { create } from 'zustand';
import type { OverlayType, Theme } from '../types';

// --- Store Interface ---

interface UIStore {
  // State
  theme: Theme;
  soundEnabled: boolean;
  hapticEnabled: boolean;
  showTutorial: boolean;
  activeOverlay: OverlayType;
  overlayPhase: string | null;

  // Actions
  toggleTheme: () => void;
  toggleSound: () => void;
  toggleHaptic: () => void;
  dismissTutorial: () => void;
  showOverlay: (type: OverlayType, phase?: string) => void;
  hideOverlay: () => void;
  setOverlayPhase: (phase: string) => void;
}

// --- Store ---

export const useUIStore = create<UIStore>((set) => ({
  theme: 'dark',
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
