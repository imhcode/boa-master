// ============================================================
// BY ONE AYO -- Splash Screen
// Animated splash with logo text + tagline
// Displays for ~1.5s then navigates onward
// ============================================================

import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';

export default function SplashScreen() {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 4,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      // Navigate to onboarding or main
      router.replace('/(onboarding)');
    }, 1500);

    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.logoContainer,
          { opacity: fadeAnim, transform: [{ scale: scaleAnim }] },
        ]}
      >
        <Text style={styles.logo}>BY ONE AYO</Text>
        <View style={styles.divider} />
        <Text style={styles.tagline}>Train your thinking through AI debate</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
  },
  logo: {
    fontSize: Typography.fontSize.hero,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    letterSpacing: 4,
  },
  divider: {
    width: 60,
    height: 2,
    backgroundColor: Colors.accent.primary,
    marginVertical: Spacing.md,
    borderRadius: 1,
  },
  tagline: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    letterSpacing: 1,
  },
});
