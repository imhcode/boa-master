/**
 * BY ONE AYO — Score Animation
 *
 * Animated score reveal for the end screen.
 * Features: counting number from 0 to final value, circular progress ring fill.
 * Uses View-based ring (no SVG dependency).
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  Easing,
  useAnimatedReaction,
  runOnJS,
  type SharedValue,
} from 'react-native-reanimated';
import Spacing from '../theme/spacing';

interface ScoreAnimationProps {
  value: number;
  maxValue: number;
  label: string;
  color: string;
  duration?: number;
}

const RING_SIZE = 120;
const RING_STROKE = 8;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;

export default function ScoreAnimation({
  value,
  maxValue,
  label,
  color,
  duration = 1500,
}: ScoreAnimationProps) {
  const progress = useSharedValue(0);
  const scale = useSharedValue(0.6);
  const opacity = useSharedValue(0);
  const [displayText, setDisplayText] = useState('0');

  // Update displayed number as progress animates
  useAnimatedReaction(
    () => progress.value,
    (current) => {
      runOnJS(setDisplayText)(Math.round(current * value).toString());
    },
  );

  useEffect(() => {
    setDisplayText('0');

    // Animate container in
    scale.value = withDelay(100, withTiming(1, {
      duration: 400,
      easing: Easing.out(Easing.back(1.2)),
    }));
    opacity.value = withDelay(100, withTiming(1, { duration: 300 }));

    // Animate progress
    const targetProgress = maxValue > 0 ? value / maxValue : 0;
    progress.value = withDelay(300, withTiming(targetProgress, {
      duration,
      easing: Easing.out(Easing.cubic),
    }));
  }, [value, maxValue, duration, progress, scale, opacity]);

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      {/* Circular progress ring */}
      <View style={styles.ringOuter}>
        {/* Background track */}
        <View
          style={[
            styles.ringTrack,
            {
              width: RING_SIZE,
              height: RING_SIZE,
              borderRadius: RING_SIZE / 2,
              borderWidth: RING_STROKE,
              borderColor: `${color}22`,
            },
          ]}
        />

        {/* Progress arcs — two halves for smooth circle fill */}
        <ProgressRing progress={progress} size={RING_SIZE} strokeWidth={RING_STROKE} color={color} />

        {/* Score number centered */}
        <View style={styles.scoreCenter}>
          <Text style={[styles.scoreValue, { color }]}>{displayText}</Text>
        </View>
      </View>

      {/* Label */}
      <Text style={styles.label}>{label}</Text>
    </Animated.View>
  );
}

// ─── View-based Progress Ring ────────────────────────────────────────
// Uses two half-circle overlays that rotate to reveal the progress arc.

function ProgressRing({
  progress,
  size,
  strokeWidth,
  color,
}: {
  progress: SharedValue<number>;
  size: number;
  strokeWidth: number;
  color: string;
}) {
  // First half: rotates from 0 to 180 degrees (covers 0% to 50%)
  const firstHalfRotation = useAnimatedStyle(() => {
    const deg = Math.min(progress.value, 0.5) * 2 * 180;
    return {
      transform: [{ rotate: `${deg}deg` }],
    };
  });

  // Second half: starts rotating after 50%, goes from 0 to 180 (covers 50% to 100%)
  const secondHalfRotation = useAnimatedStyle(() => {
    const deg = Math.max(0, (progress.value - 0.5) * 2) * 180;
    return {
      transform: [{ rotate: `${deg}deg` }],
    };
  });

  const secondHalfOpacity = useAnimatedStyle(() => ({
    opacity: progress.value > 0 ? 1 : 0,
  }));

  const halfSize = size / 2;
  const ringStyle: any = {
    position: 'absolute',
    width: size,
    height: halfSize,
    overflow: 'hidden',
  };

  const circleStyle: any = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: strokeWidth,
    borderColor: color,
    position: 'absolute',
  };

  return (
    <>
      {/* First half: top half of circle, clips bottom */}
      <Animated.View style={[ringStyle, { top: 0, left: 0 }, firstHalfRotation]}>
        <View
          style={[
            circleStyle,
            {
              top: 0,
              left: 0,
              borderTopColor: 'transparent',
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
            },
          ]}
        />
      </Animated.View>

      {/* Second half: bottom half, clips top */}
      <Animated.View
        style={[
          ringStyle,
          { bottom: 0, left: 0 },
          secondHalfRotation,
          secondHalfOpacity,
        ]}
      >
        <View
          style={[
            circleStyle,
            {
              bottom: 0,
              left: 0,
              borderBottomColor: 'transparent',
              borderLeftColor: 'transparent',
              borderRightColor: 'transparent',
            },
          ]}
        />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  ringOuter: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    width: RING_SIZE,
    height: RING_SIZE,
  },
  ringTrack: {
    // Static background ring
  },
  scoreCenter: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scoreValue: {
    fontSize: 28,
    fontWeight: '800',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#a0a0b8',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
});
