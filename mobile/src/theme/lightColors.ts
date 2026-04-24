// ============================================================
// BY ONE AYO -- Light Theme Colors
//
// Light theme palette matching the structure of colors.ts.
// Uses white/light backgrounds, dark text, same accent and
// tension colors for consistency across themes.
// ============================================================

import type { ColorsType } from './colors';

const LightColors: ColorsType = {
  // Background layers — clean light base
  background: {
    primary: '#f5f5f8',
    secondary: '#eaeaef',
    tertiary: '#dedee5',
    card: '#ffffff',
  },

  // Surface — elevated cards and modals
  surface: {
    default: '#ffffff',
    elevated: '#f0f0f5',
  },

  // Text — dark text for readability on light backgrounds
  text: {
    primary: '#1a1a2e',
    secondary: '#4a4a68',
    muted: '#8888a0',
    inverse: '#f5f5f8',
  },

  // Accent — same brand colors across themes
  accent: {
    primary: '#6c5ce7',   // purple — primary brand color
    secondary: '#00a8a3',  // slightly darker teal for light bg
    tertiary: '#e84393',   // darker pink for light bg
  },

  // Tension — same across themes (state indicators)
  tension: {
    calm: '#00b894',
    engaged: '#e6a817',    // slightly darker yellow for light bg
    heated: '#d35400',     // darker orange for light bg
    critical: '#c0392b',   // darker red for light bg
  },

  // Alignment — same across themes
  alignment: {
    ally: '#00b894',
    neutral: '#636e72',
    opponent: '#c0392b',
  },

  // Clash — adjusted for light backgrounds
  clash: {
    glow: '#6c5ce7',
    blur: '#d0d0e0',       // lighter blur for light mode
  },

  // HR — same across themes
  hr: {
    normal: '#00b894',
    engaged: '#e6a817',
    high: '#c0392b',
  },

  // Action buttons — slightly deeper for light backgrounds
  action: {
    counter: '#d35400',
    defend: '#5b4cdb',     // slightly deeper purple
    calm: '#00a878',
    walk_out: '#95a5a6',
  },

  // Utility
  border: '#d5d5e0',
  error: '#c0392b',
  success: '#00a878',
  warning: '#e6a817',
};

export default LightColors;
