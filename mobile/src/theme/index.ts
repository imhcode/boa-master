// ============================================================
// BY ONE AYO -- Theme Barrel Export
//
// Single import point for all theme-related utilities.
// Usage: import { useTheme, Colors, Spacing, Typography } from '../theme';
// ============================================================

// Re-export theme hook and provider
export { ThemeProvider, useTheme } from './ThemeProvider';

// Re-export static design tokens
export { default as Spacing } from './spacing';
export { default as Typography } from './typography';
export type { ColorsType } from './colors';

// Note: Color tokens are accessed via useTheme().colors for
// theme-aware usage, or import directly for static needs:
//   import DarkColors from './colors';
//   import LightColors from './lightColors';
