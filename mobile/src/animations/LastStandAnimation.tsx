/**
 * BY ONE AYO — Last Stand Animation (Premium Exclusive)
 *
 * Epic cinematic overlay for the rare Last Stand event (1v2 mode).
 * Features: dramatic dark blue overlay, "LAST STAND" text with golden glow,
 * user avatar with golden shield aura, opponent avatars with red aura,
 * energy particles rising from bottom, and auto-dismiss after 3.5 seconds.
 */

import React, { useEffect, useCallback, useMemo } from 'react';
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

interface LastStandAnimationProps {
  visible: boolean;
  userName: string;
  opponents: string[];
  onDismiss: () => void;
}

// Particle positions are deterministic based on index
const PARTICLE_COUNT = 12;

function getParticleStyle(index: number) {
  const col = index % 4;
  const row = Math.floor(index / 4);
  return {
    left: SCREEN_WIDTH * (0.15 + col * 0.25) + (index * 7) % 20,
    width: 4 + (index % 3) * 2,
    height: 4 + (index % 3) * 2,
  };
}

export default function LastStandAnimation({
  visible,
  userName,
  opponents,
  onDismiss,
}: LastStandAnimationProps) {
  // Overlay opacity
  const overlayOpacity = useSharedValue(0);

  // LAST STAND text
  const titleScale = useSharedValue(0.3);
  const titleOpacity = useSharedValue(0);
  const titleGlow = useSharedValue(0);

  // User avatar center
  const userScale = useSharedValue(0.6);
  const userOpacity = useSharedValue(0);

  // Golden shield aura pulsing ring
  const shieldScale = useSharedValue(0.5);
  const shieldOpacity = useSharedValue(0);
  const shieldPulse = useSharedValue(1);

  // Opponent avatars (left and right)
  const opponentLeftTranslateX = useSharedValue(-100);
  const opponentLeftOpacity = useSharedValue(0);
  const opponentRightTranslateX = useSharedValue(100);
  const opponentRightOpacity = useSharedValue(0);

  // Opponent red aura
  const opponentAuraOpacity = useSharedValue(0);

  // Subtitle
  const subtitleOpacity = useSharedValue(0);
  const subtitleTranslateY = useSharedValue(15);

  // Energy particles
  const particleOpacity = useSharedValue(0);
  const particleTranslateY = useSharedValue(60);

  // Screen shake (milder than Auto Attack)
  const screenShakeX = useSharedValue(0);

  // Derived opponent names
  const opponent1 = opponents[0] ?? '';
  const opponent2 = opponents[1] ?? '';

  const dismiss = useCallback(() => {
    overlayOpacity.value = withTiming(0, { duration: 600 });
    titleOpacity.value = withTiming(0, { duration: 300 });
    titleScale.value = withTiming(0.5, { duration: 300 });
    userOpacity.value = withTiming(0, { duration: 250 });
    shieldOpacity.value = withTiming(0, { duration: 250 });
    opponentLeftOpacity.value = withTiming(0, { duration: 200 });
    opponentRightOpacity.value = withTiming(0, { duration: 200 });
    opponentAuraOpacity.value = withTiming(0, { duration: 200 });
    subtitleOpacity.value = withTiming(0, { duration: 200 });
    particleOpacity.value = withTiming(0, { duration: 200 });
    screenShakeX.value = 0;
  }, [
    overlayOpacity, titleOpacity, titleScale,
    userOpacity, shieldOpacity,
    opponentLeftOpacity, opponentRightOpacity, opponentAuraOpacity,
    subtitleOpacity, particleOpacity, screenShakeX,
  ]);

  useEffect(() => {
    if (visible) {
      // Phase 1: Dark blue overlay fades in (0-400ms)
      overlayOpacity.value = withTiming(1, { duration: 400 });

      // Phase 2: LAST STAND text scales up with golden glow (200-700ms)
      titleScale.value = withDelay(200, withSpring(1, {
        damping: 6,
        stiffness: 160,
        mass: 0.8,
      }));
      titleOpacity.value = withDelay(200, withTiming(1, { duration: 300 }));
      titleGlow.value = withDelay(400, withSequence(
        withTiming(1, { duration: 250 }),
        withTiming(0.5, { duration: 250 }),
        withTiming(1, { duration: 250 }),
        withTiming(0.5, { duration: 250 }),
      ));

      // Phase 3: Mild screen shake (300-1000ms)
      screenShakeX.value = withDelay(300, withRepeat(
        withSequence(
          withTiming(-10, { duration: 60, easing: Easing.linear }),
          withTiming(10, { duration: 60, easing: Easing.linear }),
          withTiming(-6, { duration: 60, easing: Easing.linear }),
        ),
        3,
        false,
      ));

      // Phase 4: User avatar scales in center with golden shield (400-900ms)
      userScale.value = withDelay(400, withSpring(1, {
        damping: 10,
        stiffness: 120,
        mass: 0.6,
      }));
      userOpacity.value = withDelay(400, withTiming(1, { duration: 300 }));

      shieldScale.value = withDelay(400, withSpring(1, {
        damping: 8,
        stiffness: 100,
        mass: 0.8,
      }));
      shieldOpacity.value = withDelay(500, withTiming(0.5, { duration: 400 }));
      shieldPulse.value = withDelay(600, withRepeat(
        withSequence(
          withTiming(1.15, { duration: 600, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 600, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        true,
      ));

      // Phase 5: Opponent avatars slide in from sides (500-1000ms)
      opponentLeftTranslateX.value = withDelay(500, withTiming(0, {
        duration: 400,
        easing: Easing.out(Easing.cubic),
      }));
      opponentLeftOpacity.value = withDelay(500, withTiming(1, { duration: 350 }));

      opponentRightTranslateX.value = withDelay(500, withTiming(0, {
        duration: 400,
        easing: Easing.out(Easing.cubic),
      }));
      opponentRightOpacity.value = withDelay(500, withTiming(1, { duration: 350 }));

      opponentAuraOpacity.value = withDelay(600, withRepeat(
        withSequence(
          withTiming(0.5, { duration: 500 }),
          withTiming(0.2, { duration: 500 }),
        ),
        2,
        true,
      ));

      // Phase 6: Energy particles rise from bottom (600-2000ms)
      particleOpacity.value = withDelay(600, withSequence(
        withTiming(0.7, { duration: 300 }),
        withTiming(0.7, { duration: 1000 }),
        withTiming(0, { duration: 400 }),
      ));
      particleTranslateY.value = withDelay(600, withTiming(-SCREEN_HEIGHT * 0.8, {
        duration: 1800,
        easing: Easing.out(Easing.cubic),
      }));

      // Phase 7: Subtitle fades in (900-1300ms)
      subtitleOpacity.value = withDelay(900, withTiming(1, { duration: 400 }));
      subtitleTranslateY.value = withDelay(900, withTiming(0, {
        duration: 400,
        easing: Easing.out(Easing.cubic),
      }));

      // Phase 8: Auto-dismiss after 3.5 seconds
      const timer = setTimeout(() => {
        runOnJS(dismiss)();
        runOnJS(onDismiss)();
      }, 3500);

      return () => {
        clearTimeout(timer);
        cancelAnimation(screenShakeX);
        cancelAnimation(shieldPulse);
        cancelAnimation(particleTranslateY);
        cancelAnimation(opponentAuraOpacity);
      };
    } else {
      cancelAnimation(overlayOpacity);
      cancelAnimation(titleScale);
      cancelAnimation(titleOpacity);
      cancelAnimation(titleGlow);
      cancelAnimation(screenShakeX);
      cancelAnimation(userScale);
      cancelAnimation(userOpacity);
      cancelAnimation(shieldScale);
      cancelAnimation(shieldOpacity);
      cancelAnimation(shieldPulse);
      cancelAnimation(opponentLeftTranslateX);
      cancelAnimation(opponentLeftOpacity);
      cancelAnimation(opponentRightTranslateX);
      cancelAnimation(opponentRightOpacity);
      cancelAnimation(opponentAuraOpacity);
      cancelAnimation(subtitleOpacity);
      cancelAnimation(subtitleTranslateY);
      cancelAnimation(particleOpacity);
      cancelAnimation(particleTranslateY);

      overlayOpacity.value = 0;
      titleScale.value = 0.3;
      titleOpacity.value = 0;
      titleGlow.value = 0;
      screenShakeX.value = 0;
      userScale.value = 0.6;
      userOpacity.value = 0;
      shieldScale.value = 0.5;
      shieldOpacity.value = 0;
      shieldPulse.value = 1;
      opponentLeftTranslateX.value = -100;
      opponentLeftOpacity.value = 0;
      opponentRightTranslateX.value = 100;
      opponentRightOpacity.value = 0;
      opponentAuraOpacity.value = 0;
      subtitleOpacity.value = 0;
      subtitleTranslateY.value = 15;
      particleOpacity.value = 0;
      particleTranslateY.value = 60;
    }
  }, [
    visible, dismiss, onDismiss, overlayOpacity, titleScale, titleOpacity, titleGlow,
    screenShakeX, userScale, userOpacity, shieldScale, shieldOpacity, shieldPulse,
    opponentLeftTranslateX, opponentLeftOpacity, opponentRightTranslateX, opponentRightOpacity,
    opponentAuraOpacity, subtitleOpacity, subtitleTranslateY, particleOpacity, particleTranslateY,
  ]);

  // ─── Animated Styles ─────────────────────────────────────────────

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
    transform: [{ translateX: screenShakeX.value }],
  }));

  const titleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: titleScale.value }],
    opacity: titleOpacity.value,
    textShadowOffset: { width: 0, height: titleGlow.value * 15 },
    textShadowRadius: titleGlow.value * 30,
    textShadowColor: '#f9ca24',
  }));

  const userStyle = useAnimatedStyle(() => ({
    transform: [{ scale: userScale.value }],
    opacity: userOpacity.value,
  }));

  const shieldStyle = useAnimatedStyle(() => ({
    transform: [{ scale: shieldScale.value * shieldPulse.value }],
    opacity: shieldOpacity.value,
  }));

  const opponentLeftStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: opponentLeftTranslateX.value }],
    opacity: opponentLeftOpacity.value,
  }));

  const opponentRightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: opponentRightTranslateX.value }],
    opacity: opponentRightOpacity.value,
  }));

  const opponentAuraStyle = useAnimatedStyle(() => ({
    opacity: opponentAuraOpacity.value,
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
    transform: [{ translateY: subtitleTranslateY.value }],
  }));

  const particleAnimatedStyle = useAnimatedStyle(() => ({
    opacity: particleOpacity.value,
    transform: [{ translateY: particleTranslateY.value }],
  }));

  // Memoize particles
  const particles = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => getParticleStyle(i)),
    [],
  );

  if (!visible) return null;

  return (
    <Animated.View style={[styles.overlay, overlayStyle]} pointerEvents="none">
      {/* Dark blue tinted overlay */}
      <View style={styles.darkBlueTint} />

      {/* Golden vignette edges */}
      <View style={styles.goldenVignette} />

      {/* Energy particles rising from bottom */}
      <Animated.View style={[styles.particleContainer, particleAnimatedStyle]}>
        {particles.map((pStyle, i) => (
          <View
            key={i}
            style={[
              styles.particle,
              {
                left: pStyle.left,
                width: pStyle.width,
                height: pStyle.height,
              },
            ]}
          />
        ))}
      </Animated.View>

      {/* LAST STAND title */}
      <Animated.Text style={[styles.titleText, titleStyle]}>
        LAST STAND
      </Animated.Text>

      {/* Battle layout: opponent — user — opponent */}
      <View style={styles.battleRow}>
        {/* Left opponent */}
        <Animated.View style={opponentLeftStyle}>
          <View style={styles.opponentWrapper}>
            <Animated.View style={[styles.opponentAura, opponentAuraStyle]} />
            <View style={styles.opponentAvatar}>
              <Text style={styles.opponentInitial}>{opponent1.charAt(0)}</Text>
            </View>
            <Text style={styles.opponentName} numberOfLines={1}>{opponent1}</Text>
          </View>
        </Animated.View>

        {/* User (center) with golden shield aura */}
        <View style={styles.userWrapper}>
          <Animated.View style={[styles.shieldAura, shieldStyle]} />
          <Animated.View style={userStyle}>
            <View style={styles.userAvatar}>
              <Text style={styles.userInitial}>{userName.charAt(0).toUpperCase()}</Text>
            </View>
          </Animated.View>
          <Text style={styles.userName} numberOfLines={1}>{userName}</Text>
        </View>

        {/* Right opponent */}
        <Animated.View style={opponentRightStyle}>
          <View style={styles.opponentWrapper}>
            <Animated.View style={[styles.opponentAura, opponentAuraStyle]} />
            <View style={styles.opponentAvatar}>
              <Text style={styles.opponentInitial}>{opponent2.charAt(0)}</Text>
            </View>
            <Text style={styles.opponentName} numberOfLines={1}>{opponent2}</Text>
          </View>
        </Animated.View>
      </View>

      {/* Subtitle */}
      <Animated.Text style={[styles.subtitle, subtitleStyle]}>
        1 vs 2 — Prove them wrong!
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 250,
    justifyContent: 'center',
    alignItems: 'center',
  },
  darkBlueTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5, 10, 30, 0.88)',
  },
  goldenVignette: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 0,
    borderWidth: 50,
    borderColor: 'rgba(249, 202, 36, 0.08)',
  },
  particleContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: SCREEN_HEIGHT,
  },
  particle: {
    position: 'absolute',
    bottom: -10,
    borderRadius: 50,
    backgroundColor: '#f9ca24',
    shadowColor: '#f9ca24',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
  },
  titleText: {
    fontSize: 48,
    fontWeight: '900',
    color: Colors.text.primary,
    letterSpacing: 5,
    textShadowColor: '#f9ca24',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  battleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.xxl,
    gap: Spacing.xl,
  },
  userWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 90,
    minHeight: 110,
  },
  shieldAura: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 55,
    borderWidth: 3,
    borderColor: '#f9ca24',
    backgroundColor: 'rgba(249, 202, 36, 0.08)',
  },
  userAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(249, 202, 36, 0.2)',
    borderWidth: 2,
    borderColor: '#f9ca24',
    justifyContent: 'center',
    alignItems: 'center',
  },
  userInitial: {
    fontSize: 28,
    fontWeight: '800',
    color: '#f9ca24',
  },
  userName: {
    marginTop: Spacing.sm,
    fontSize: 14,
    fontWeight: '700',
    color: '#f9ca24',
    letterSpacing: 0.5,
  },
  opponentWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 70,
    minHeight: 100,
  },
  opponentAura: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 45,
    backgroundColor: Colors.tension.critical,
    opacity: 0.15,
  },
  opponentAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(214, 48, 49, 0.2)',
    borderWidth: 2,
    borderColor: Colors.tension.critical,
    justifyContent: 'center',
    alignItems: 'center',
  },
  opponentInitial: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.tension.critical,
  },
  opponentName: {
    marginTop: Spacing.sm,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.text.secondary,
    letterSpacing: 0.3,
  },
  subtitle: {
    marginTop: Spacing.lg,
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(249, 202, 36, 0.8)',
    letterSpacing: 1,
  },
});
