/**
 * BY ONE AYO — Clash Animation Overlay
 *
 * Full-screen overlay animation triggered during CLASH moments.
 * Features: red tinted overlay, "CLASH!" text with glow, avatar shake,
 * lightning effect lines, and auto-dismiss after 2 seconds.
 */

import React, { useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withRepeat,
  withDelay,
  withSpring,
  Easing,
  cancelAnimation,
  runOnJS,
} from 'react-native-reanimated';
import Colors from '../theme/colors';
import Spacing from '../theme/spacing';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface ClashAnimationProps {
  visible: boolean;
  agent1Name: string;
  agent2Name: string;
  onDismiss: () => void;
}

export default function ClashAnimation({
  visible,
  agent1Name,
  agent2Name,
  onDismiss,
}: ClashAnimationProps) {
  // Overlay opacity
  const overlayOpacity = useSharedValue(0);

  // CLASH text scale and opacity
  const clashScale = useSharedValue(0.3);
  const clashOpacity = useSharedValue(0);
  const clashGlow = useSharedValue(0);

  // Agent name positions
  const agent1TranslateX = useSharedValue(-80);
  const agent1Opacity = useSharedValue(0);
  const agent2TranslateX = useSharedValue(80);
  const agent2Opacity = useSharedValue(0);

  // Shake values for both avatars
  const shake1 = useSharedValue(0);
  const shake2 = useSharedValue(0);

  // Lightning lines
  const lightningOpacity = useSharedValue(0);
  const lightningOffset = useSharedValue(0);

  const dismiss = useCallback(() => {
    // Fade everything out
    overlayOpacity.value = withTiming(0, { duration: 400 });
    clashOpacity.value = withTiming(0, { duration: 300 });
    clashScale.value = withTiming(0.5, { duration: 300 });
    agent1Opacity.value = withTiming(0, { duration: 200 });
    agent2Opacity.value = withTiming(0, { duration: 200 });
    lightningOpacity.value = withTiming(0, { duration: 200 });
  }, [overlayOpacity, clashOpacity, clashScale, agent1Opacity, agent2Opacity, lightningOpacity]);

  useEffect(() => {
    if (visible) {
      // Phase 1: Overlay fades in (0-300ms)
      overlayOpacity.value = withTiming(1, { duration: 300 });

      // Phase 2: CLASH text scales up with glow (200-600ms)
      clashScale.value = withDelay(200, withSpring(1, {
        damping: 8,
        stiffness: 200,
        mass: 0.6,
      }));
      clashOpacity.value = withDelay(200, withTiming(1, { duration: 200 }));
      clashGlow.value = withDelay(300, withSequence(
        withTiming(1, { duration: 150 }),
        withTiming(0.5, { duration: 150 }),
        withTiming(1, { duration: 150 }),
      ));

      // Phase 3: Agent names slide in from sides (300-600ms)
      agent1TranslateX.value = withDelay(300, withTiming(0, {
        duration: 350,
        easing: Easing.out(Easing.cubic),
      }));
      agent1Opacity.value = withDelay(300, withTiming(1, { duration: 300 }));

      agent2TranslateX.value = withDelay(300, withTiming(0, {
        duration: 350,
        easing: Easing.out(Easing.cubic),
      }));
      agent2Opacity.value = withDelay(300, withTiming(1, { duration: 300 }));

      // Phase 4: Lightning lines (400-1200ms)
      lightningOpacity.value = withDelay(400, withSequence(
        withTiming(0.8, { duration: 100 }),
        withTiming(0.3, { duration: 80 }),
        withTiming(0.9, { duration: 100 }),
        withTiming(0, { duration: 200 }),
      ));
      lightningOffset.value = withDelay(400, withRepeat(
        withSequence(
          withTiming(-3, { duration: 50 }),
          withTiming(3, { duration: 50 }),
        ),
        8,
        true,
      ));

      // Phase 5: Shake both agents (500-800ms)
      const shakePattern = withSequence(
        withTiming(-10, { duration: 40, easing: Easing.linear }),
        withTiming(10, { duration: 40, easing: Easing.linear }),
        withTiming(-6, { duration: 40, easing: Easing.linear }),
        withTiming(6, { duration: 40, easing: Easing.linear }),
        withTiming(0, { duration: 40, easing: Easing.linear }),
      );
      shake1.value = withDelay(500, shakePattern);
      shake2.value = withDelay(600, shakePattern);

      // Phase 6: Auto-dismiss after 2 seconds
      const timer = setTimeout(() => {
        runOnJS(dismiss)();
        runOnJS(onDismiss)();
      }, 2000);

      return () => {
        clearTimeout(timer);
        cancelAnimation(shake1);
        cancelAnimation(shake2);
        cancelAnimation(lightningOffset);
      };
    } else {
      // Reset all values
      cancelAnimation(overlayOpacity);
      cancelAnimation(clashScale);
      cancelAnimation(clashOpacity);
      cancelAnimation(shake1);
      cancelAnimation(shake2);
      cancelAnimation(lightningOpacity);
      cancelAnimation(lightningOffset);

      overlayOpacity.value = 0;
      clashScale.value = 0.3;
      clashOpacity.value = 0;
      clashGlow.value = 0;
      agent1TranslateX.value = -80;
      agent1Opacity.value = 0;
      agent2TranslateX.value = 80;
      agent2Opacity.value = 0;
      shake1.value = 0;
      shake2.value = 0;
      lightningOpacity.value = 0;
      lightningOffset.value = 0;
    }
  }, [visible, dismiss, onDismiss, overlayOpacity, clashScale, clashOpacity, clashGlow,
      agent1TranslateX, agent1Opacity, agent2TranslateX, agent2Opacity,
      shake1, shake2, lightningOpacity, lightningOffset]);

  // ─── Animated Styles ───────────────────────────────────────────────

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const clashTextStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: clashScale.value },
    ],
    opacity: clashOpacity.value,
    textShadowOffset: { width: 0, height: clashGlow.value * 15 },
    textShadowRadius: clashGlow.value * 30,
    textShadowColor: Colors.clash.glow,
  }));

  const agent1Style = useAnimatedStyle(() => ({
    transform: [
      { translateX: agent1TranslateX.value + shake1.value },
    ],
    opacity: agent1Opacity.value,
  }));

  const agent2Style = useAnimatedStyle(() => ({
    transform: [
      { translateX: agent2TranslateX.value + shake2.value },
    ],
    opacity: agent2Opacity.value,
  }));

  const lightningStyle = useAnimatedStyle(() => ({
    opacity: lightningOpacity.value,
    transform: [{ translateY: lightningOffset.value }],
  }));

  if (!visible) return null;

  return (
    <Animated.View style={[styles.overlay, overlayStyle]} pointerEvents="none">
      {/* Red tinted overlay */}
      <View style={styles.redTint} />

      {/* Lightning lines */}
      <Animated.View style={[styles.lightningContainer, lightningStyle]}>
        <View style={[styles.lightningLine, { top: SCREEN_HEIGHT * 0.2, left: SCREEN_WIDTH * 0.15, width: 2, height: 80 }]} />
        <View style={[styles.lightningLine, { top: SCREEN_HEIGHT * 0.15, left: SCREEN_WIDTH * 0.85, width: 2, height: 60 }]} />
        <View style={[styles.lightningLine, { top: SCREEN_HEIGHT * 0.3, left: SCREEN_WIDTH * 0.5, width: 3, height: 100, transform: [{ rotate: '15deg' }] }]} />
        <View style={[styles.lightningLine, { top: SCREEN_HEIGHT * 0.1, left: SCREEN_WIDTH * 0.35, width: 2, height: 50, transform: [{ rotate: '-10deg' }] }]} />
        <View style={[styles.lightningLine, { top: SCREEN_HEIGHT * 0.25, left: SCREEN_WIDTH * 0.7, width: 2, height: 70, transform: [{ rotate: '20deg' }] }]} />
      </Animated.View>

      {/* CLASH text */}
      <Animated.Text style={[styles.clashText, clashTextStyle]}>
        CLASH!
      </Animated.Text>

      {/* Agent names */}
      <View style={styles.agentsRow}>
        <Animated.View style={agent1Style}>
          <Text style={[styles.agentName, styles.agentLeft]}>{agent1Name}</Text>
        </Animated.View>

        <Text style={styles.vsText}>VS</Text>

        <Animated.View style={agent2Style}>
          <Text style={[styles.agentName, styles.agentRight]}>{agent2Name}</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  redTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(214, 48, 49, 0.15)',
  },
  lightningContainer: {
    ...StyleSheet.absoluteFillObject,
  },
  lightningLine: {
    position: 'absolute',
    backgroundColor: Colors.tension.critical,
    shadowColor: Colors.tension.critical,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
  },
  clashText: {
    fontSize: 56,
    fontWeight: '900',
    color: Colors.text.primary,
    letterSpacing: 6,
    textShadowColor: Colors.clash.glow,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  agentsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.xl,
    gap: Spacing.lg,
  },
  agentName: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text.primary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: 20,
    backgroundColor: 'rgba(108, 92, 231, 0.3)',
    borderWidth: 1,
    borderColor: Colors.clash.glow,
  },
  agentLeft: {
    textAlign: 'left',
  },
  agentRight: {
    textAlign: 'right',
  },
  vsText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.tension.critical,
    letterSpacing: 2,
  },
});
