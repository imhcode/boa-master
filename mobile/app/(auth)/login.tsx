// ============================================================
// BY ONE AYO -- Login Screen
// Simple login with User ID or guest access
// ============================================================

import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { apiClient, setToken } from '../../src/utils/api';

export default function LoginScreen() {
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    const trimmed = userId.trim();
    if (!trimmed) {
      setError('User ID is required');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data } = await apiClient.post<{ token: string; role: string }>(
        '/auth/login',
        { userId: trimmed },
        { skipAuth: true },
      );

      await AsyncStorage.setItem('auth_token', data.token);
      setToken(data.token);
      router.replace('/(main)');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = async () => {
    setGuestLoading(true);
    setError('');

    try {
      const { data } = await apiClient.post<{ userId: string; token: string }>(
        '/auth/guest',
        {},
        { skipAuth: true },
      );

      await AsyncStorage.setItem('auth_token', data.token);
      setToken(data.token);
      router.replace('/(main)');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create guest account';
      setError(message);
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.content}>
        {/* Logo */}
        <Text style={styles.logo}>BY ONE AYO</Text>
        <View style={styles.divider} />
        <Text style={styles.tagline}>Train your thinking through AI debate</Text>

        {/* Form */}
        <View style={styles.form}>
          <Text style={styles.label}>User ID</Text>
          <TextInput
            style={styles.input}
            value={userId}
            onChangeText={(text) => {
              setUserId(text);
              setError('');
            }}
            placeholder="Enter your User ID"
            placeholderTextColor={Colors.text.muted}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading && !guestLoading}
          />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <Pressable
            style={[styles.loginButton, (loading || !userId.trim()) && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading || !userId.trim()}
          >
            {loading ? (
              <ActivityIndicator color={Colors.text.primary} />
            ) : (
              <Text style={styles.loginButtonText}>Login</Text>
            )}
          </Pressable>
        </View>

        {/* Guest option */}
        <View style={styles.guestSection}>
          <View style={styles.separator}>
            <View style={styles.separatorLine} />
            <Text style={styles.separatorText}>or</Text>
            <View style={styles.separatorLine} />
          </View>

          <Pressable
            style={[styles.guestButton, guestLoading && styles.buttonDisabled]}
            onPress={handleGuest}
            disabled={guestLoading}
          >
            {guestLoading ? (
              <ActivityIndicator color={Colors.text.primary} />
            ) : (
              <Text style={styles.guestButtonText}>Continue as Guest</Text>
            )}
          </Pressable>
        </View>

        {/* Register link */}
        <Pressable
          style={styles.registerLink}
          onPress={() => router.push('/(auth)/register')}
        >
          <Text style={styles.registerLinkText}>
            Don&apos;t have an account? <Text style={styles.registerLinkHighlight}>Create one</Text>
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    justifyContent: 'center',
  },
  logo: {
    fontSize: Typography.fontSize.hero,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    textAlign: 'center',
    letterSpacing: 4,
  },
  divider: {
    width: 60,
    height: 2,
    backgroundColor: Colors.accent.primary,
    marginVertical: Spacing.md,
    borderRadius: 1,
    alignSelf: 'center',
  },
  tagline: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    letterSpacing: 1,
    marginBottom: Spacing.xxl,
  },
  form: {
    gap: Spacing.sm,
  },
  label: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.medium as '500',
    color: Colors.text.secondary,
    marginBottom: Spacing.xs,
  },
  input: {
    backgroundColor: Colors.surface.default,
    borderRadius: 10,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  errorText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.error,
  },
  loginButton: {
    backgroundColor: Colors.accent.primary,
    paddingVertical: Spacing.md,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  loginButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  guestSection: {
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  separatorText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
  },
  guestButton: {
    backgroundColor: Colors.surface.default,
    paddingVertical: Spacing.md,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  guestButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.medium as '500',
    color: Colors.text.secondary,
  },
  registerLink: {
    marginTop: Spacing.xl,
    alignItems: 'center',
  },
  registerLinkText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
  },
  registerLinkHighlight: {
    color: Colors.accent.primary,
    fontWeight: Typography.fontWeight.semibold as '600',
  },
});
