/**
 * BY ONE AYO — Auto Attack (Boss Moment) Animation
 *
 * Full-screen cinematic overlay for the rare Boss Moment auto attack.
 * Features: dark overlay, "BOSS MOMENT" text with red glow, boss agent
 * avatar/name with menacing red aura, screen shake, red lightning bolts,
 * and auto-dismiss after 3 seconds.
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

interface AutoAttackAnimationProps {
  visible: boolean;
  bossAgentName: string;
  onDismiss: () => void;
}

export default function AutoAttackAnimation({
  visible,
  bossAgentName,
  onDismiss,
}: AutoAttackAnimationProps) {
  // Overlay opacity (darker than Clash)
  const overlayOpacity = useSharedValue(0);

  // BOSS MOMENT text scale and opacity
  const titleScale = useSharedValue(0.3);
  const titleOpacity = useSharedValue(0);
  const titleGlow = useSharedValue(0);

  // Boss agent name position and opacity
  const agentTranslateY = useSharedValue(30);
  const agentOpacity = useSharedValue(0);

  // Subtitle
  const subtitleOpacity = useSharedValue(0);
  const subtitleTranslateY = useSharedValue(15);

  // Screen shake
  const screenShakeX = useSharedValue(0);
  const screenShakeY = useSharedValue(0);

  // Red aura pulse on boss agent
  const auraScale = useSharedValue(0.8);
  const auraOpacity = useSharedValue(0);

  // Red lightning bolts
  const lightningOpacity = useSharedValue(0);
  const lightningOffsetX = useSharedValue(0);

  const dismiss = useCallback(() => {
    overlayOpacity.value = withTiming(0, { duration: 500 });
    titleOpacity.value = withTiming(0, { duration: 300 });
    titleScale.value = withTiming(0.5, { duration: 300 });
    agentOpacity.value = withTiming(0, { duration: 200 });
    subtitleOpacity.value = withTiming(0, { duration: 200 });
    auraOpacity.value = withTiming(0, { duration: 200 });
    lightningOpacity.value = withTiming(0, { duration: 200 });
    screenShakeX.value = 0;
    screenShakeY.value = 0;
  }, [
    overlayOpacity, titleOpacity, titleScale,
    agentOpacity, subtitleOpacity, auraOpacity,
    lightningOpacity, screenShakeX, screenShakeY,
  ]);

  useEffect(() => {
    if (visible) {
      // Phase 1: Dark overlay fades in (0-400ms) — darker than Clash
      overlayOpacity.value = withTiming(1, { duration: 400 });

      // Phase 2: BOSS MOMENT text scales up with red glow (200-700ms)
      titleScale.value = withDelay(200, withSpring(1, {
        damping: 6,
        stiffness: 180,
        mass: 0.7,
      }));
      titleOpacity.value = withDelay(200, withTiming(1, { duration: 250 }));
      titleGlow.value = withDelay(400, withSequence(
        withTiming(1, { duration: 200 }),
        withTiming(0.6, { duration: 200 }),
        withTiming(1, { duration: 200 }),
        withTiming(0.6, { duration: 200 }),
      ));

      // Phase 3: Screen shake starts (300-1200ms) — heavier than Clash
      const heavyShakeX = withRepeat(
        withSequence(
          withTiming(-16, { duration: 50, easing: Easing.linear }),
          withTiming(14, { duration: 50, easing: Easing.linear }),
          withTiming(-10, { duration: 50, easing: Easing.linear }),
          withTiming(8, { duration: 50, easing: Easing.linear }),
          withTiming(-4, { duration: 50, easing: Easing.linear }),
        ),
        4,
        false,
      );
      const heavyShakeY = withRepeat(
        withSequence(
          withTiming(-8, { duration: 60, easing: Easing.linear }),
          withTiming(6, { duration: 60, easing: Easing.linear }),
          withTiming(-4, { duration: 60, easing: Easing.linear }),
        ),
        3,
        false,
      );
      screenShakeX.value = withDelay(300, heavyShakeX);
      screenShakeY.value = withDelay(300, heavyShakeY);

      // Phase 4: Red lightning bolts flash (400-1500ms)
      lightningOpacity.value = withDelay(400, withSequence(
        withTiming(0.9, { duration: 100 }),
        withTiming(0.2, { duration: 80 }),
        withTiming(1, { duration: 100 }),
        withTiming(0.3, { duration: 80 }),
        withTiming(0.8, { duration: 100 }),
        withTiming(0, { duration: 300 }),
      ));
      lightningOffsetX.value = withDelay(400, withRepeat(
        withSequence(
          withTiming(-4, { duration: 40 }),
          withTiming(4, { duration: 40 }),
        ),
        10,
        true,
      ));

      // Phase 5: Boss agent name slides up with red aura (500-900ms)
      auraScale.value = withDelay(500, withRepeat(
        withSequence(
          withTiming(1.3, { duration: 500, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 500, easing: Easing.inOut(Easing.ease) }),
        ),
        3,
        true,
      ));
      auraOpacity.value = withDelay(500, withTiming(0.6, { duration: 400 }));

      agentTranslateY.value = withDelay(500, withTiming(0, {
        duration: 400,
        easing: Easing.out(Easing.cubic),
      }));
      agentOpacity.value = withDelay(500, withTiming(1, { duration: 350 }));

      // Phase 6: Subtitle fades in (800-1200ms)
      subtitleOpacity.value = withDelay(800, withTiming(1, { duration: 400 }));
      subtitleTranslateY.value = withDelay(800, withTiming(0, {
        duration: 400,
        easing: Easing.out(Easing.cubic),
      }));

      // Phase 7: Auto-dismiss after 3 seconds
      const timer = setTimeout(() => {
        runOnJS(dismiss)();
        runOnJS(onDismiss)();
      }, 3000);

      return () => {
        clearTimeout(timer);
        cancelAnimation(screenShakeX);
        cancelAnimation(screenShakeY);
        cancelAnimation(lightningOpacity);
        cancelAnimation(lightningOffsetX);
        cancelAnimation(auraScale);
      };
    } else {
      cancelAnimation(overlayOpacity);
      cancelAnimation(titleScale);
      cancelAnimation(titleOpacity);
      cancelAnimation(titleGlow);
      cancelAnimation(screenShakeX);
      cancelAnimation(screenShakeY);
      cancelAnimation(lightningOpacity);
      cancelAnimation(lightningOffsetX);
      cancelAnimation(agentTranslateY);
      cancelAnimation(agentOpacity);
      cancelAnimation(subtitleOpacity);
      cancelAnimation(subtitleTranslateY);
      cancelAnimation(auraScale);
      cancelAnimation(auraOpacity);

      overlayOpacity.value = 0;
      titleScale.value = 0.3;
      titleOpacity.value = 0;
      titleGlow.value = 0;
      screenShakeX.value = 0;
      screenShakeY.value = 0;
      lightningOpacity.value = 0;
      lightningOffsetX.value = 0;
      agentTranslateY.value = 30;
      agentOpacity.value = 0;
      subtitleOpacity.value = 0;
      subtitleTranslateY.value = 15;
      auraScale.value = 0.8;
      auraOpacity.value = 0;
    }
  }, [
    visible, dismiss, onDismiss, overlayOpacity, titleScale, titleOpacity, titleGlow,
    screenShakeX, screenShakeY, lightningOpacity, lightningOffsetX,
    agentTranslateY, agentOpacity, subtitleOpacity, subtitleTranslateY,
    auraScale, auraOpacity,
  ]);

  // ─── Animated Styles ─────────────────────────────────────────────

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
    transform: [
      { translateX: screenShakeX.value },
      { translateY: screenShakeY.value },
    ],
  }));

  const titleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: titleScale.value }],
    opacity: titleOpacity.value,
    textShadowOffset: { width: 0, height: titleGlow.value * 18 },
    textShadowRadius: titleGlow.value * 35,
    textShadowColor: Colors.tension.critical,
  }));

  const agentStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: agentTranslateY.value }],
    opacity: agentOpacity.value,
  }));

  const auraStyle = useAnimatedStyle(() => ({
    transform: [{ scale: auraScale.value }],
    opacity: auraOpacity.value,
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
    transform: [{ translateY: subtitleTranslateY.value }],
  }));

  const lightningStyle = useAnimatedStyle(() => ({
    opacity: lightningOpacity.value,
    transform: [{ translateX: lightningOffsetX.value }],
  }));

  if (!visible) return null;

  return (
    <Animated.View style={[styles.overlay, overlayStyle]} pointerEvents="none">
      {/* Dark tinted overlay — darker than Clash */}
      <View style={styles.darkTint} />

      {/* Red vignette edges */}
      <View style={styles.redVignette} />

      {/* Red lightning bolts */}
      <Animated.View style={[styles.lightningContainer, lightningStyle]}>
        <View style={[styles.lightningBolt, { top: SCREEN_HEIGHT * 0.1, left: SCREEN_WIDTH * 0.1, height: 120, transform: [{ rotate: '-15deg' }] }]} />
        <View style={[styles.lightningBolt, { top: SCREEN_HEIGHT * 0.05, left: SCREEN_WIDTH * 0.88, height: 100, transform: [{ rotate: '20deg' }] }]} />
        <View style={[styles.lightningBolt, { top: SCREEN_HEIGHT * 0.35, left: SCREEN_WIDTH * 0.45, height: 140, width: 3, transform: [{ rotate: '8deg' }] }]} />
        <View style={[styles.lightningBolt, { top: SCREEN_HEIGHT * 0.2, left: SCREEN_WIDTH * 0.25, height: 80, transform: [{ rotate: '-25deg' }] }]} />
        <View style={[styles.lightningBolt, { top: SCREEN_HEIGHT * 0.15, left: SCREEN_WIDTH * 0.65, height: 110, transform: [{ rotate: '12deg' }] }]} />
        <View style={[styles.lightningBolt, { top: SCREEN_HEIGHT * 0.4, left: SCREEN_WIDTH * 0.8, height: 90, transform: [{ rotate: '-8deg' }] }]} />
      </Animated.View>

      {/* Warning icon + BOSS MOMENT text */}
      <Animated.Text style={[styles.titleText, titleStyle]}>
        BOSS MOMENT
      </Animated.Text>

      {/* Boss agent name with red aura */}
      <View style={styles.agentContainer}>
        <Animated.View style={[styles.redAura, auraStyle]} />
        <Animated.View style={agentStyle}>
          <Text style={styles.agentName}>{bossAgentName}</Text>
        </Animated.View>
      </View>

      {/* Subtitle */}
      <Animated.Text style={[styles.subtitle, subtitleStyle]}>
        They see through your argument...
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  darkTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
  },
  redVignette: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 0,
    borderWidth: 60,
    borderColor: 'rgba(214, 48, 49, 0.12)',
  },
  lightningContainer: {
    ...StyleSheet.absoluteFillObject,
  },
  lightningBolt: {
    position: 'absolute',
    width: 2,
    backgroundColor: Colors.tension.critical,
    shadowColor: Colors.tension.critical,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 12,
  },
  titleText: {
    fontSize: 42,
    fontWeight: '900',
    color: Colors.text.primary,
    letterSpacing: 4,
    textShadowColor: Colors.tension.critical,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 25,
  },
  agentContainer: {
    marginTop: Spacing.xl,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 160,
    minHeight: 80,
  },
  redAura: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 40,
    backgroundColor: Colors.tension.critical,
    opacity: 0.2,
  },
  agentName: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.text.primary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    borderRadius: 24,
    backgroundColor: 'rgba(214, 48, 49, 0.25)',
    borderWidth: 2,
    borderColor: Colors.tension.critical,
    letterSpacing: 1,
  },
  subtitle: {
    marginTop: Spacing.lg,
    fontSize: 15,
    fontWeight: '500',
    color: 'rgba(240, 240, 245, 0.7)',
    fontStyle: 'italic',
    letterSpacing: 0.5,
  },
});
