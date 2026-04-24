/**
 * BY ONE AYO — Debate Transition Animations
 *
 * Smooth transitions between debate phases with background color pulses
 * based on tension levels. Wraps children with animated background effects.
 *
 * Phases: normal, clash, auto_attack, last_stand
 */

import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withRepeat,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';
import Colors from '../theme/colors';

export type DebatePhase = 'normal' | 'clash' | 'auto_attack' | 'last_stand';

interface DebateTransitionProps {
  phase: DebatePhase;
  tension: number; // 0–100
  children: React.ReactNode;
}

// Phase → background color mapping
const PHASE_COLORS: Record<DebatePhase, string> = {
  normal: 'transparent',
  clash: 'rgba(214, 48, 49, 0.08)',
  auto_attack: 'rgba(214, 48, 49, 0.18)',
  last_stand: 'rgba(5, 10, 30, 0.25)',
};

// Phase → border glow color mapping
const PHASE_GLOW_COLORS: Record<DebatePhase, string> = {
  normal: 'transparent',
  clash: Colors.clash.glow,
  auto_attack: Colors.tension.critical,
  last_stand: '#f9ca24',
};

export default function DebateTransition({
  phase,
  tension,
  children,
}: DebateTransitionProps) {
  // Background overlay opacity — transitions between phases
  const bgOpacity = useSharedValue(0);

  // Tension pulse opacity
  const pulseOpacity = useSharedValue(0);

  // Border glow opacity
  const glowOpacity = useSharedValue(0);

  useEffect(() => {
    // Transition background based on phase
    if (phase === 'normal') {
      bgOpacity.value = withTiming(0, { duration: 800, easing: Easing.out(Easing.cubic) });
      glowOpacity.value = withTiming(0, { duration: 600 });
    } else {
      bgOpacity.value = withTiming(1, { duration: 400 });
      glowOpacity.value = withTiming(0.6, { duration: 500 });
    }

    return () => {
      cancelAnimation(bgOpacity);
      cancelAnimation(pulseOpacity);
      cancelAnimation(glowOpacity);
    };
  }, [phase, bgOpacity, pulseOpacity, glowOpacity]);

  // Tension pulse — subtle background pulse based on tension level
  useEffect(() => {
    if (tension >= 70) {
      // Heated or critical — pulse the background
      const intensity = (tension - 70) / 30; // 0–1 range for 70–100
      const pulseSpeed = 800 - intensity * 400; // faster pulse at higher tension

      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0.06 * intensity, {
            duration: pulseSpeed,
            easing: Easing.inOut(Easing.ease),
          }),
          withTiming(0, {
            duration: pulseSpeed,
            easing: Easing.inOut(Easing.ease),
          }),
        ),
        -1,
        true,
      );
    } else {
      cancelAnimation(pulseOpacity);
      pulseOpacity.value = 0;
    }
  }, [tension, pulseOpacity]);

  // ─── Animated Styles ─────────────────────────────────────────────

  const bgStyle = useAnimatedStyle(() => ({
    ...StyleSheet.absoluteFillObject,
    opacity: bgOpacity.value,
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    ...StyleSheet.absoluteFillObject,
    opacity: pulseOpacity.value,
  }));

  const glowStyle = useAnimatedStyle(() => ({
    ...StyleSheet.absoluteFillObject,
    opacity: glowOpacity.value,
  }));

  // Derive phase-specific background color
  const phaseBgColor = PHASE_COLORS[phase];

  // Tension pulse color — transitions from warm to red
  const tensionPulseColor = tension >= 80
    ? Colors.tension.critical
    : tension >= 50
      ? Colors.tension.engaged
      : Colors.tension.calm;

  return (
    <View style={styles.container}>
      {/* Phase background overlay */}
      <Animated.View style={[bgStyle, { backgroundColor: phaseBgColor }]} />

      {/* Tension pulse overlay */}
      <Animated.View style={[pulseStyle, { backgroundColor: tensionPulseColor }]} />

      {/* Phase border glow */}
      <Animated.View style={[styles.borderGlow, glowStyle, {
        borderColor: PHASE_GLOW_COLORS[phase],
      }]} />

      {/* Content */}
      <View style={styles.content}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  content: {
    flex: 1,
    zIndex: 1,
  },
  borderGlow: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 0,
    borderWidth: 2,
    pointerEvents: 'none',
  },
});
