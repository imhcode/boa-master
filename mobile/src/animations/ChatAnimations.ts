/**
 * BY ONE AYO — Chat Animation Helpers
 *
 * Reanimated-based animation hooks for chat message transitions.
 * Each hook returns an animated style + a trigger function.
 */

import {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withRepeat,
  withSpring,
  withDelay,
  Easing,
  cancelAnimation,
  type SharedValue,
} from 'react-native-reanimated';
import { useEffect, useCallback } from 'react';

// ─── Slide In From Right (user message) ─────────────────────────────

export function useSlideInFromRight(trigger: boolean) {
  const translateX = useSharedValue(80);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (trigger) {
      translateX.value = withTiming(0, {
        duration: 300,
        easing: Easing.out(Easing.cubic),
      });
      opacity.value = withTiming(1, { duration: 250 });
    }
  }, [trigger, translateX, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    opacity: opacity.value,
  }));

  return { animatedStyle };
}

// ─── Slide In From Left (agent message) ─────────────────────────────

export function useSlideInFromLeft(trigger: boolean) {
  const translateX = useSharedValue(-80);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (trigger) {
      translateX.value = withTiming(0, {
        duration: 300,
        easing: Easing.out(Easing.cubic),
      });
      opacity.value = withTiming(1, { duration: 250 });
    }
  }, [trigger, translateX, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    opacity: opacity.value,
  }));

  return { animatedStyle };
}

// ─── Fade In Up ─────────────────────────────────────────────────────

export function useFadeInUp(trigger: boolean, delayMs = 0) {
  const translateY = useSharedValue(20);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (trigger) {
      translateY.value = withDelay(delayMs, withTiming(0, {
        duration: 350,
        easing: Easing.out(Easing.cubic),
      }));
      opacity.value = withDelay(delayMs, withTiming(1, { duration: 300 }));
    }
  }, [trigger, translateY, opacity, delayMs]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  return { animatedStyle };
}

// ─── Pulse Animation ────────────────────────────────────────────────

export function usePulseAnimation(active: boolean) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (active) {
      scale.value = withRepeat(
        withSequence(
          withTiming(1.08, { duration: 600, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 600, easing: Easing.inOut(Easing.ease) }),
        ),
        -1, // infinite
        true, // reverse
      );
      opacity.value = withRepeat(
        withSequence(
          withTiming(0.7, { duration: 600 }),
          withTiming(1, { duration: 600 }),
        ),
        -1,
        true,
      );
    } else {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      scale.value = 1;
      opacity.value = 1;
    }
  }, [active, scale, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return { animatedStyle };
}

// ─── Shake Animation ────────────────────────────────────────────────

export function useShakeAnimation(trigger: boolean) {
  const translateX = useSharedValue(0);

  useEffect(() => {
    if (trigger) {
      translateX.value = withSequence(
        withTiming(-12, { duration: 50, easing: Easing.linear }),
        withTiming(12, { duration: 50, easing: Easing.linear }),
        withTiming(-8, { duration: 50, easing: Easing.linear }),
        withTiming(8, { duration: 50, easing: Easing.linear }),
        withTiming(-4, { duration: 50, easing: Easing.linear }),
        withTiming(4, { duration: 50, easing: Easing.linear }),
        withTiming(0, { duration: 50, easing: Easing.linear }),
      );
    }
  }, [trigger, translateX]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return { animatedStyle };
}

// ─── Scale In ───────────────────────────────────────────────────────

export function useScaleIn(trigger: boolean) {
  const scale = useSharedValue(0.8);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (trigger) {
      scale.value = withSpring(1, {
        damping: 12,
        stiffness: 150,
        mass: 0.8,
      });
      opacity.value = withTiming(1, { duration: 200 });
    }
  }, [trigger, scale, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return { animatedStyle };
}

// ─── Shared Value Helper ────────────────────────────────────────────

export function useAnimatedValue(initialValue: number): SharedValue<number> {
  return useSharedValue(initialValue);
}

// ─── Trigger Callback (for imperative animation control) ────────────

export function useTriggerAnimation() {
  const trigger = useSharedValue(0);

  const fire = useCallback(() => {
    trigger.value = withSequence(
      withTiming(1, { duration: 1 }),
      withTiming(0, { duration: 1 }),
    );
  }, [trigger]);

  return { trigger, fire };
}
