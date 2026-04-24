/**
 * BY ONE AYO — Typography System
 *
 * Font sizes, weights, and line heights for consistent text styling.
 * Uses the system default font stack via React Native's default.
 */

export type TypographyType = {
  // Font sizes in dp
  fontSize: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
    title: number;
    hero: number;
  };

  // Font weights as string values for React Native
  fontWeight: {
    regular: string;
    medium: string;
    semibold: string;
    bold: string;
  };

  // Line heights mapped to each font size for consistent vertical rhythm
  lineHeight: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
    title: number;
    hero: number;
  };
};

const Typography: TypographyType = {
  // Font sizes
  fontSize: {
    xs: 10,
    sm: 12,
    md: 14,
    lg: 16,
    xl: 20,
    xxl: 24,
    title: 28,
    hero: 36,
  },

  // Font weights
  fontWeight: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },

  // Line heights — approximately 1.4x to 1.5x the font size for readability
  lineHeight: {
    xs: 14,
    sm: 17,
    md: 20,
    lg: 22,
    xl: 28,
    xxl: 34,
    title: 38,
    hero: 44,
  },
};

export default Typography;
