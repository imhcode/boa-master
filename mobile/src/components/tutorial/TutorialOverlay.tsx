// ============================================================
// BY ONE AYO — Tutorial Overlay
//
// Full-screen overlay with animated tooltip cards that guide
// new users through UI elements. Uses React Native Animated
// API for fade + scale entrance animations.
//
// Usage:
//   <TutorialOverlay
//     visible={isVisible}
//     step={currentStep}
//     totalSteps={8}
//     onNext={nextStep}
//     onSkip={skipTutorial}
//     onDone={completeTutorial}
//   />
// ============================================================

import { useEffect, useRef, useCallback } from 'react';
import {
  Animated,
  Dimensions,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import Spacing from '../../theme/spacing';
import Typography from '../../theme/typography';
import type { TutorialStep } from './TutorialStep';

// ─── Types ────────────────────────────────────────────────────

type TutorialOverlayProps = {
  /** Whether the overlay is visible */
  visible: boolean;
  /** The current tutorial step to display */
  step: TutorialStep;
  /** Total number of steps in this tutorial */
  totalSteps: number;
  /** Current step index (1-based display) */
  currentIndex: number;
  /** Advance to the next step */
  onNext: () => void;
  /** Skip the entire tutorial */
  onSkip: () => void;
  /** Complete the tutorial (called on last step) */
  onDone: () => void;
};

// ─── Layout ───────────────────────────────────────────────────

const SCREEN = Dimensions.get('window');
const TOOLTIP_MAX_WIDTH = 300;
const TOOLTIP_BORDER_RADIUS = 16;
const ARROW_SIZE = 12;
const CARD_PADDING = Spacing.lg;

// ─── Component ────────────────────────────────────────────────

export default function TutorialOverlay({
  visible,
  step,
  totalSteps,
  currentIndex,
  onNext,
  onSkip,
  onDone,
}: TutorialOverlayProps) {
  // Animated values
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const tooltipScale = useRef(new Animated.Value(0.8)).current;
  const tooltipOpacity = useRef(new Animated.Value(0)).current;

  // Reset animation when step changes
  useEffect(() => {
    if (visible) {
      tooltipScale.setValue(0.8);
      tooltipOpacity.setValue(0);

      Animated.sequence([
        Animated.timing(backdropOpacity, {
          toValue: 0.75,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.parallel([
          Animated.spring(tooltipScale, {
            toValue: 1,
            friction: 8,
            tension: 50,
            useNativeDriver: true,
          }),
          Animated.timing(tooltipOpacity, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    } else {
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, step.id, backdropOpacity, tooltipScale, tooltipOpacity]);

  const handleAction = useCallback(() => {
    if (step.action === 'done' || currentIndex >= totalSteps) {
      onDone();
    } else {
      onNext();
    }
  }, [step.action, currentIndex, totalSteps, onDone, onNext]);

  if (!visible) return null;

  const isLastStep = currentIndex >= totalSteps;
  const isCenter = step.position === 'center';

  // Button label
  const actionLabel = step.action === 'interact'
    ? 'Got it'
    : isLastStep
      ? 'Got it'
      : 'Next';

  return (
    <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
      {/* Invisible pressable area — taps on backdrop skip tutorial */}
      <Pressable style={StyleSheet.absoluteFill} onPress={onSkip} />

      {/* Tooltip card */}
      {isCenter ? (
        <Animated.View
          style={[
            styles.tooltipCard,
            styles.tooltipCenter,
            { maxWidth: TOOLTIP_MAX_WIDTH, transform: [{ scale: tooltipScale }], opacity: tooltipOpacity },
          ]}
        >
          <Text style={styles.stepIndicator}>{currentIndex} / {totalSteps}</Text>
          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.description}>{step.description}</Text>
          <View style={styles.buttonRow}>
            <Pressable style={styles.skipButton} onPress={onSkip}>
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
            <Pressable style={styles.nextButton} onPress={handleAction}>
              <Text style={styles.nextText}>{actionLabel}</Text>
            </Pressable>
          </View>
        </Animated.View>
      ) : (
        <Animated.View
          style={[
            styles.tooltipCard,
            positionStyle(step.position as Exclude<TutorialStep['position'], 'center'>),
            { maxWidth: TOOLTIP_MAX_WIDTH, transform: [{ scale: tooltipScale }], opacity: tooltipOpacity },
          ]}
        >
          <Text style={styles.stepIndicator}>{currentIndex} / {totalSteps}</Text>
          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.description}>{step.description}</Text>
          {arrow(step.position as Exclude<TutorialStep['position'], 'center'>)}
          <View style={styles.buttonRow}>
            <Pressable style={styles.skipButton} onPress={onSkip}>
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
            <Pressable style={styles.nextButton} onPress={handleAction}>
              <Text style={styles.nextText}>{actionLabel}</Text>
            </Pressable>
          </View>
        </Animated.View>
      )}
    </Animated.View>
  );
}

// ─── Position helpers ─────────────────────────────────────────

function positionStyle(position: Exclude<TutorialStep['position'], 'center'>) {
  switch (position) {
    case 'top':
      return { top: 60, alignSelf: 'center' as const };
    case 'bottom':
      return { bottom: 120, alignSelf: 'center' as const };
    case 'left':
      return { left: Spacing.lg, top: SCREEN.height * 0.35 };
    case 'right':
      return { right: Spacing.lg, top: SCREEN.height * 0.35 };
  }
}

/** Small arrow pointing toward the target */
function arrow(position: Exclude<TutorialStep['position'], 'center'>) {
  const baseArrow = {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid' as const,
  };

  switch (position) {
    case 'bottom':
      return (
        <View
          style={[
            baseArrow,
            styles.arrowTop,
            {
              borderLeftWidth: ARROW_SIZE,
              borderRightWidth: ARROW_SIZE,
              borderBottomWidth: ARROW_SIZE,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
            },
          ]}
        />
      );
    case 'top':
      return (
        <View
          style={[
            baseArrow,
            styles.arrowBottom,
            {
              borderLeftWidth: ARROW_SIZE,
              borderRightWidth: ARROW_SIZE,
              borderTopWidth: ARROW_SIZE,
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
            },
          ]}
        />
      );
    case 'left':
      return (
        <View
          style={[
            baseArrow,
            styles.arrowRight,
            {
              borderTopWidth: ARROW_SIZE,
              borderBottomWidth: ARROW_SIZE,
              borderLeftWidth: ARROW_SIZE,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
            },
          ]}
        />
      );
    case 'right':
      return (
        <View
          style={[
            baseArrow,
            styles.arrowLeft,
            {
              borderTopWidth: ARROW_SIZE,
              borderBottomWidth: ARROW_SIZE,
              borderRightWidth: ARROW_SIZE,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
            },
          ]}
        />
      );
  }
}

// ─── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    zIndex: 300,
    justifyContent: 'center',
    alignItems: 'center',
  },

  tooltipCard: {
    backgroundColor: '#1e1e3a',
    borderRadius: TOOLTIP_BORDER_RADIUS,
    borderWidth: 1,
    borderColor: '#6c5ce7',
    padding: CARD_PADDING,
    marginHorizontal: Spacing.lg,
    shadowColor: '#6c5ce7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 12,
  },

  tooltipCenter: {
    alignSelf: 'center',
  },

  stepIndicator: {
    fontSize: Typography.fontSize.xs,
    color: '#a0a0b8',
    marginBottom: Spacing.xs,
  },

  title: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
    color: '#f0f0f5',
    marginBottom: Spacing.sm,
  },

  description: {
    fontSize: Typography.fontSize.md,
    color: '#a0a0b8',
    lineHeight: Typography.lineHeight.lg,
    marginBottom: Spacing.md,
  },

  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
  },

  skipButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
  },

  skipText: {
    fontSize: Typography.fontSize.md,
    color: '#606078',
    fontWeight: Typography.fontWeight.medium as '500',
  },

  nextButton: {
    backgroundColor: '#6c5ce7',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
  },

  nextText: {
    fontSize: Typography.fontSize.md,
    color: '#f0f0f5',
    fontWeight: Typography.fontWeight.semibold as '600',
  },

  // Arrow positions
  arrowTop: {
    position: 'absolute',
    top: -ARROW_SIZE,
    left: '50%',
    marginLeft: -ARROW_SIZE,
    borderBottomColor: '#1e1e3a',
  },

  arrowBottom: {
    position: 'absolute',
    bottom: -ARROW_SIZE,
    left: '50%',
    marginLeft: -ARROW_SIZE,
    borderTopColor: '#1e1e3a',
  },

  arrowLeft: {
    position: 'absolute',
    left: -ARROW_SIZE,
    top: '50%',
    marginTop: -ARROW_SIZE,
    borderRightColor: '#1e1e3a',
  },

  arrowRight: {
    position: 'absolute',
    right: -ARROW_SIZE,
    top: '50%',
    marginTop: -ARROW_SIZE,
    borderLeftColor: '#1e1e3a',
  },
});
