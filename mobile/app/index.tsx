// ============================================================
// BY ONE AYO -- Entry Screen
// Root index — checks auth state then redirects appropriately
// ============================================================

import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import Colors from '../src/theme/colors';
import Spacing from '../src/theme/spacing';
import Typography from '../src/theme/typography';
import { apiClient, setToken } from '../src/utils/api';

export default function IndexScreen() {
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    async function checkAuth() {
      try {
        const token = await AsyncStorage.getItem('auth_token');

        if (!token) {
          router.replace('/(onboarding)');
          return;
        }

        // Set token in cache so apiClient can send it
        setToken(token);

        // Validate token with backend
        const { status } = await apiClient.get<{ valid: boolean }>(
          '/auth/check',
          { skipAuth: false },
        );

        if (status === 200) {
          router.replace('/(main)');
        } else {
          await AsyncStorage.removeItem('auth_token');
          router.replace('/(auth)/login');
        }
      } catch {
        // Token invalid or network error — go to login
        try {
          await AsyncStorage.removeItem('auth_token');
        } catch {
          // Ignore
        }
        router.replace('/(auth)/login');
      } finally {
        setIsChecking(false);
      }
    }

    checkAuth();
  }, []);

  if (isChecking) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.logo}>BY ONE AYO</Text>
        <ActivityIndicator color={Colors.accent.primary} size="large" />
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: Colors.background.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  logo: {
    fontSize: Typography.fontSize.hero,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    letterSpacing: 4,
  },
});
