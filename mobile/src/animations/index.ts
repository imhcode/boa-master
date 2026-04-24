/**
 * BY ONE AYO — Animation Components & Hooks
 *
 * Barrel export for all animation utilities.
 */

// Chat animation hooks
export {
  useSlideInFromRight,
  useSlideInFromLeft,
  useFadeInUp,
  usePulseAnimation,
  useShakeAnimation,
  useScaleIn,
  useAnimatedValue,
  useTriggerAnimation,
} from './ChatAnimations';

// Animation components
export { default as ClashAnimation } from './ClashAnimation';
export { default as TypingIndicator } from './TypingIndicator';
export { default as ScoreAnimation } from './ScoreAnimation';
