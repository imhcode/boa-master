// ============================================================
// BY ONE AYO — Outcome Banner Component
// Full-width banner showing debate outcome with animation
// ============================================================

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import Spacing from '../theme/spacing';
import Typography from '../theme/typography';

type DebateOutcome = 'WIN' | 'LOSE' | 'GIVE_UP' | 'STALEMATE';

type OutcomeBannerProps = {
  outcome: DebateOutcome;
};

const OUTCOME_CONFIG: Record<
  DebateOutcome,
  { label: string; bg: string; text: string; border: string }
> = {
  WIN: {
    label: 'VICTORY',
    bg: 'rgba(0, 184, 148, 0.15)',
    text: '#00b894',
    border: 'rgba(0, 184, 148, 0.4)',
  },
  LOSE: {
    label: 'DEFEAT',
    bg: 'rgba(214, 48, 49, 0.15)',
    text: '#d63031',
    border: 'rgba(214, 48, 49, 0.4)',
  },
  GIVE_UP: {
    label: 'GAVE UP',
    bg: 'rgba(99, 110, 114, 0.15)',
    text: '#636e72',
    border: 'rgba(99, 110, 114, 0.4)',
  },
  STALEMATE: {
    label: 'STALEMATE',
    bg: 'rgba(253, 203, 110, 0.15)',
    text: '#fdcb6e',
    border: 'rgba(253, 203, 110, 0.4)',
  },
};

export default function OutcomeBanner({ outcome }: OutcomeBannerProps) {
  const config = OUTCOME_CONFIG[outcome];
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 8,
        tension: 60,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, scale]);

  return (
    <Animated.View
      style={[
        styles.banner,
        {
          backgroundColor: config.bg,
          borderColor: config.border,
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      <Text style={[styles.text, { color: config.text }]}>
        {config.label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    alignSelf: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: 12,
    borderWidth: 1.5,
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
  },
  text: {
    fontSize: Typography.fontSize.xxl,
    fontWeight: Typography.fontWeight.bold as '700',
    letterSpacing: 3,
  },
});
