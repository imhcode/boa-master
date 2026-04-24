/**
 * BY ONE AYO — Spacing System
 *
 * Consistent spacing scale used across all UI components.
 * Values are in density-independent pixels (dp).
 */

export type SpacingType = {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  xxl: number;
};

const Spacing: SpacingType = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export default Spacing;
