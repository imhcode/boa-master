/**
 * BY ONE AYO — Typing Indicator
 *
 * Animated typing indicator shown while an agent is "thinking".
 * Features: 3 bouncing dots, agent name display, subtle glow behind dots.
 */

import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withRepeat,
  withTiming,
  Easing,
  withDelay,
  cancelAnimation,
} from 'react-native-reanimated';
import Colors from '../theme/colors';
import Spacing from '../theme/spacing';

interface TypingIndicatorProps {
  visible: boolean;
  agentName: string;
}

const DOT_COUNT = 3;
const DOT_SIZE = 10;
const DOT_GAP = 6;
const BOUNCE_HEIGHT = -8;
const BOUNCE_DURATION = 400;

function Dot({ delayMs }: { delayMs: number }) {
  const translateY = useSharedValue(0);
  const scale = useSharedValue(0.8);

  useEffect(() => {
    const pattern = withRepeat(
      withSequence(
        withTiming(BOUNCE_HEIGHT, {
          duration: BOUNCE_DURATION,
          easing: Easing.inOut(Easing.ease),
        }),
        withTiming(0, {
          duration: BOUNCE_DURATION,
          easing: Easing.inOut(Easing.ease),
        }),
      ),
      -1,
    );

    const scalePattern = withRepeat(
      withSequence(
        withTiming(1.2, { duration: BOUNCE_DURATION, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.8, { duration: BOUNCE_DURATION, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
    );

    translateY.value = withDelay(delayMs, pattern);
    scale.value = withDelay(delayMs, scalePattern);

    return () => {
      cancelAnimation(translateY);
      cancelAnimation(scale);
      translateY.value = 0;
      scale.value = 0.8;
    };
  }, [delayMs, translateY, scale]);

  const dotStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <Animated.View style={[styles.dot, dotStyle]} />
  );
}

export default function TypingIndicator({ visible, agentName }: TypingIndicatorProps) {
  if (!visible) return null;

  return (
    <View style={styles.container}>
      {/* Agent name */}
      <Text style={styles.agentName}>{agentName}</Text>

      {/* Dots row with glow */}
      <View style={styles.dotsRow}>
        {/* Glow behind dots */}
        <View style={styles.glow} />

        {Array.from({ length: DOT_COUNT }, (_, i) => (
          <Dot key={i} delayMs={i * (BOUNCE_DURATION / DOT_COUNT)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  agentName: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.text.muted,
    fontStyle: 'italic',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DOT_GAP,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: 12,
    position: 'relative',
  },
  glow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(108, 92, 231, 0.1)',
    borderRadius: 12,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: Colors.accent.primary,
    shadowColor: Colors.accent.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
  },
});
