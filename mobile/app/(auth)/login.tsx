// ============================================================
// BY ONE AYO — Login Screen
// Email/password login, Google OAuth, and guest access
// ============================================================

import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri, useAuthRequest } from 'expo-auth-session';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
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

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { apiClient } from '../../src/utils/api';
import { useAuthStore } from '../../src/store/authStore';

// Complete the web browser session when OAuth redirect returns
WebBrowser.maybeCompleteAuthSession();

const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const setAuthFromToken = useAuthStore((s) => s.setAuthFromToken);

  // ─── Google OAuth (web-based, works in Expo Go) ───────────
  const redirectUri = makeRedirectUri({ scheme: 'byoneayo' });

  const [, googleResponse, promptAsync] = useAuthRequest(
    {
      clientId: GOOGLE_CLIENT_ID,
      scopes: ['openid', 'profile', 'email'],
      redirectUri,
      responseType: 'id_token',
    },
    {
      authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    },
  );

  useEffect(() => {
    if (googleResponse?.type === 'success' && googleResponse.params?.id_token) {
      handleGoogleToken(googleResponse.params.id_token);
    } else if (googleResponse?.type === 'error') {
      setGoogleLoading(false);
      setError('Google Sign-In was cancelled or failed');
    }
  }, [googleResponse]);

  const handleGoogleToken = async (idToken: string) => {
    try {
      const { data } = await apiClient.post<{
        token: string;
        role: 'guest' | 'user';
        isNewUser: boolean;
      }>('/auth/google', { idToken }, { skipAuth: true });

      await setAuthFromToken(data.token);
      router.replace('/(main)/debate');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Google login failed';
      setError(message);
    } finally {
      setGoogleLoading(false);
    }
  };

  // ─── Email/Password Login ─────────────────────────────────
  const handleLogin = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError('Email and password are required');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data } = await apiClient.post<{
        token: string;
        role: 'guest' | 'user';
      }>('/auth/login', { email: trimmedEmail, password }, { skipAuth: true });

      await setAuthFromToken(data.token);
      router.replace('/(main)/debate');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  // ─── Google Sign-In Button ────────────────────────────────
  const handleGoogleLogin = async () => {
    if (!GOOGLE_CLIENT_ID) {
      setError('Google Sign-In is not configured');
      return;
    }
    setGoogleLoading(true);
    setError('');
    await promptAsync();
  };

  // ─── Guest Login ──────────────────────────────────────────
  const handleGuest = async () => {
    setGuestLoading(true);
    setError('');

    try {
      const { data } = await apiClient.post<{
        userId: string;
        token: string;
        role: 'guest';
      }>('/auth/guest', {}, { skipAuth: true });

      await setAuthFromToken(data.token);
      router.replace('/(main)/debate');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create guest account';
      setError(message);
    } finally {
      setGuestLoading(false);
    }
  };

  const isDisabled = loading || googleLoading || guestLoading;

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
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setError('');
            }}
            placeholder="you@example.com"
            placeholderTextColor={Colors.text.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!isDisabled}
          />

          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setError('');
              }}
              placeholder="Enter your password"
              placeholderTextColor={Colors.text.muted}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry={!showPassword}
              editable={!isDisabled}
            />
            <Pressable
              style={styles.showPasswordBtn}
              onPress={() => setShowPassword(!showPassword)}
              hitSlop={8}
            >
              <Text style={styles.showPasswordText}>
                {showPassword ? 'Hide' : 'Show'}
              </Text>
            </Pressable>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <Pressable
            style={[styles.loginButton, (loading || !email.trim() || !password) && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading || !email.trim() || !password}
          >
            {loading ? (
              <ActivityIndicator color={Colors.text.primary} />
            ) : (
              <Text style={styles.loginButtonText}>Login</Text>
            )}
          </Pressable>
        </View>

        {/* Google Login */}
        <Pressable
          style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
          onPress={handleGoogleLogin}
          disabled={googleLoading}
        >
          {googleLoading ? (
            <ActivityIndicator color={Colors.text.primary} />
          ) : (
            <Text style={styles.googleButtonText}>Sign in with Google</Text>
          )}
        </Pressable>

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
              <ActivityIndicator color={Colors.text.secondary} />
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
  passwordRow: {
    position: 'relative',
  },
  passwordInput: {
    paddingRight: 60,
  },
  showPasswordBtn: {
    position: 'absolute',
    right: Spacing.sm,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  showPasswordText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.accent.secondary,
    fontWeight: Typography.fontWeight.medium as '500',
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
  googleButton: {
    backgroundColor: Colors.surface.elevated,
    paddingVertical: Spacing.md,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.md,
  },
  googleButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.medium as '500',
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
