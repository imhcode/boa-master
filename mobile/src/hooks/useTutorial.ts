// ============================================================
// BY ONE AYO — useTutorial Hook
//
// Manages tutorial state for a single screen. Persists
// completion status in AsyncStorage so tutorials only show
// on first visit. Provides manual reset for testing.
//
// Usage:
//   const tutorial = useTutorial('debate');
//   // tutorial.isVisible, tutorial.currentStep, tutorial.nextStep(), ...
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';

import { getTutorialSteps } from '../data/tutorial-steps';
import type { TutorialScreenKey, TutorialStep } from '../components/tutorial/TutorialStep';

// ─── AsyncStorage adapter ─────────────────────────────────────
// Reuses the same pattern as ThemeProvider — falls back to
// in-memory if AsyncStorage is not installed.

const TUTORIAL_PREFIX = '@by_one_ayo_tutorial_';

let storage: {
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
  removeItem: (k: string) => Promise<void>;
} | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  storage = require('@react-native-async-storage/async-storage').default;
} catch {
  const memoryStore: Record<string, string> = {};
  storage = {
    getItem: (k: string) => Promise.resolve(memoryStore[k] ?? null),
    setItem: (k: string, v: string) => {
      memoryStore[k] = v;
      return Promise.resolve();
    },
    removeItem: (k: string) => {
      delete memoryStore[k];
      return Promise.resolve();
    },
  };
}

// ─── Return type ──────────────────────────────────────────────

interface UseTutorialReturn {
  /** All steps for this screen */
  steps: TutorialStep[];
  /** Current step data (null if tutorial is not active) */
  currentStep: TutorialStep | null;
  /** Current 1-based step index */
  currentIndex: number;
  /** Whether the overlay should be visible */
  isVisible: boolean;
  /** Whether this tutorial has been completed before */
  isCompleted: boolean;
  /** Start showing the tutorial (override first-visit logic) */
  showTutorial: () => void;
  /** Manually hide the tutorial without marking complete */
  hideTutorial: () => void;
  /** Advance to the next step */
  nextStep: () => void;
  /** Skip the entire tutorial and mark complete */
  skipTutorial: () => void;
  /** Complete the tutorial and mark done */
  completeTutorial: () => void;
  /** Force reset so the tutorial shows again on next visit */
  resetTutorial: () => void;
}

// ─── Hook ─────────────────────────────────────────────────────

export function useTutorial(screenKey: TutorialScreenKey): UseTutorialReturn {
  const steps = getTutorialSteps(screenKey);
  const [stepIndex, setStepIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const hasCheckedRef = useRef(false);

  const storageKey = `${TUTORIAL_PREFIX}${screenKey}`;

  // Check AsyncStorage on mount — only show if not completed
  useEffect(() => {
    if (hasCheckedRef.current) return;
    hasCheckedRef.current = true;

    storage!.getItem(storageKey).then((value) => {
      if (value === 'completed') {
        setIsCompleted(true);
      } else {
        // First visit — start tutorial
        setStepIndex(0);
        setIsVisible(true);
      }
    }).catch(() => {
      // On error, still show tutorial
      setStepIndex(0);
      setIsVisible(true);
    });
  }, [storageKey]);

  const markCompleted = useCallback(() => {
    setIsCompleted(true);
    setIsVisible(false);
    setStepIndex(0);
    storage!.setItem(storageKey, 'completed').catch(() => {});
  }, [storageKey]);

  const showTutorial = useCallback(() => {
    setStepIndex(0);
    setIsVisible(true);
  }, []);

  const hideTutorial = useCallback(() => {
    setIsVisible(false);
  }, []);

  const nextStep = useCallback(() => {
    if (stepIndex < steps.length - 1) {
      setStepIndex((i) => i + 1);
    } else {
      markCompleted();
    }
  }, [stepIndex, steps.length, markCompleted]);

  const skipTutorial = useCallback(() => {
    markCompleted();
  }, [markCompleted]);

  const completeTutorial = useCallback(() => {
    markCompleted();
  }, [markCompleted]);

  const resetTutorial = useCallback(() => {
    storage!.removeItem(storageKey).catch(() => {});
    setIsCompleted(false);
    setStepIndex(0);
    setIsVisible(true);
  }, [storageKey]);

  return {
    steps,
    currentStep: isVisible ? steps[stepIndex] ?? null : null,
    currentIndex: stepIndex + 1,
    isVisible,
    isCompleted,
    showTutorial,
    hideTutorial,
    nextStep,
    skipTutorial,
    completeTutorial,
    resetTutorial,
  };
}
