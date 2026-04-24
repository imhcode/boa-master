// ============================================================
// BY ONE AYO — Tutorial Context
//
// React Context that coordinates tutorial display across screens.
// Prevents overlapping tutorials and provides global control.
//
// Wrap the app with <TutorialProvider> and use the
// useTutorialContext hook to check if any tutorial is active.
// ============================================================

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

import type { TutorialScreenKey } from '../components/tutorial/TutorialStep';

// ─── Context Types ────────────────────────────────────────────

interface TutorialContextValue {
  /** Which screen currently has an active tutorial (null if none) */
  activeScreen: TutorialScreenKey | null;
  /** Whether any tutorial is currently showing */
  isTutorialActive: boolean;
  /** Register that a screen is showing its tutorial */
  setActive: (screen: TutorialScreenKey | null) => void;
}

// ─── Context ──────────────────────────────────────────────────

const TutorialContext = createContext<TutorialContextValue>({
  activeScreen: null,
  isTutorialActive: false,
  setActive: () => {},
});

// ─── Provider ─────────────────────────────────────────────────

export function TutorialProvider({ children }: { children: React.ReactNode }) {
  const [activeScreen, setActiveScreen] = useState<TutorialScreenKey | null>(null);

  const setActive = useCallback((screen: TutorialScreenKey | null) => {
    setActiveScreen(screen);
  }, []);

  const value = useMemo<TutorialContextValue>(
    () => ({
      activeScreen,
      isTutorialActive: activeScreen !== null,
      setActive,
    }),
    [activeScreen, setActive],
  );

  return (
    <TutorialContext.Provider value={value}>
      {children}
    </TutorialContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────

export function useTutorialContext(): TutorialContextValue {
  return useContext(TutorialContext);
}
