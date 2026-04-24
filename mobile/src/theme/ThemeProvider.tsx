// ============================================================
// BY ONE AYO -- Theme Provider
//
// Provides dark/light theme context with persistence via
// AsyncStorage. Wraps the app to supply color tokens and
// theme toggle functionality.
// ============================================================

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import DarkColors from './colors';
import LightColors from './lightColors';
import type { ColorsType } from './colors';

// --- AsyncStorage adapter ---
// Uses AsyncStorage when available, falls back to in-memory.

const THEME_STORAGE_KEY = '@by_one_ayo_theme';

let storage: { getItem: (k: string) => Promise<string | null>; setItem: (k: string, v: string) => Promise<void> } | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  storage = require('@react-native-async-storage/async-storage').default;
} catch {
  // AsyncStorage not installed — use in-memory fallback
  const memoryStore: Record<string, string> = {};
  storage = {
    getItem: (k: string) => Promise.resolve(memoryStore[k] ?? null),
    setItem: (k: string, v: string) => {
      memoryStore[k] = v;
      return Promise.resolve();
    },
  };
}

// --- Context Types ---

type ThemeMode = 'dark' | 'light';

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  colors: ColorsType;
  toggleTheme: () => void;
}

// --- Context ---

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  isDark: true,
  colors: DarkColors,
  toggleTheme: () => {},
});

// --- Provider ---

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>('dark');

  // Load persisted theme on mount
  useEffect(() => {
    storage!.getItem(THEME_STORAGE_KEY).then((stored: string | null) => {
      if (stored === 'light' || stored === 'dark') {
        setTheme(stored);
      }
    });
  }, []);

  // Persist theme changes
  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      storage!.setItem(THEME_STORAGE_KEY, next).catch(() => {});
      return next;
    });
  };

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: theme === 'dark',
      colors: theme === 'dark' ? DarkColors : LightColors,
      toggleTheme,
    }),
    [theme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

// --- Hook ---

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
