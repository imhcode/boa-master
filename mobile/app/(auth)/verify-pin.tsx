// ============================================================
// BY ONE AYO — Verify PIN Screen
// 6-digit PIN verification after registration
// ============================================================

import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { apiClient } from '../../src/utils/api';
import { useAuthStore } from '../../src/store/authStore';

const PIN_LENGTH = 6;
const RESEND_COOLDOWN = 60;

export default function VerifyPinScreen() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const [pin, setPin] = useState<string[]>(Array(PIN_LENGTH).fill(''));
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendTimer, setResendTimer] = useState(RESEND_COOLDOWN);
  const [success, setSuccess] = useState(false);

  const inputRefs = useRef<TextInput[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const setAuthFromToken = useAuthStore((s) => s.setAuthFromToken);

  // Countdown timer for resend
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Auto-focus first input on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  const handlePinChange = (index: number, value: string) => {
    // Only allow digits
    const digit = value.replace(/\D/g, '');
    if (digit.length > 1) return;

    setError('');

    const newPin = [...pin];
    newPin[index] = digit;
    setPin(newPin);

    // Auto-focus next input
    if (digit && index < PIN_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all filled
    if (newPin.every((d) => d !== '') && digit) {
      handleVerify(newPin.join(''));
    }
  };

  const handleKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !pin[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
      const newPin = [...pin];
      newPin[index - 1] = '';
      setPin(newPin);
    }
  };

  const handleVerify = async (pinCode: string) => {
    setLoading(true);
    setError('');

    try {
      const { data } = await apiClient.post<{
        success: boolean;
        token: string;
      }>('/auth/verify-pin', { email: email || '', pin: pinCode }, { skipAuth: true });

      if (data.success && data.token) {
        setSuccess(true);
        await setAuthFromToken(data.token);

        setTimeout(() => {
          router.replace('/(main)/debate');
        }, 800);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Verification failed';
      setError(message);
      // Clear PIN on error
      setPin(Array(PIN_LENGTH).fill(''));
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0 || resendLoading) return;

    setResendLoading(true);
    setError('');

    try {
      await apiClient.post('/auth/resend-pin', {
        email: email || '',
      }, { skipAuth: true });

      setResendTimer(RESEND_COOLDOWN);
      timerRef.current = setInterval(() => {
        setResendTimer((prev) => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to resend PIN';
      setError(message);
    } finally {
      setResendLoading(false);
    }
  };

  const maskedEmail = email
    ? email.replace(/(.{2})(.*)(@.*)/, '$1***$3')
    : 'your email';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.content}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.secondary} />
        </Pressable>

        <Text style={styles.title}>Verify Email</Text>
        <Text style={styles.subtitle}>
          We sent a 6-digit PIN to{'\n'}
          <Text style={styles.emailHighlight}>{maskedEmail}</Text>
        </Text>

        {/* PIN Input Boxes */}
        <View style={styles.pinContainer}>
          {pin.map((digit, index) => (
            <TextInput
              key={index}
              ref={(ref) => {
                if (ref) inputRefs.current[index] = ref;
              }}
              style={[
                styles.pinBox,
                digit && styles.pinBoxFilled,
                error && styles.pinBoxError,
                success && styles.pinBoxSuccess,
              ]}
              value={digit}
              onChangeText={(value) => handlePinChange(index, value)}
              onKeyPress={({ nativeEvent }) => handleKeyPress(index, nativeEvent.key)}
              keyboardType="numeric"
              maxLength={1}
              selectTextOnFocus
              editable={!loading && !success}
            />
          ))}
        </View>

        {/* Status messages */}
        {loading && (
          <View style={styles.statusContainer}>
            <ActivityIndicator color={Colors.accent.primary} />
            <Text style={styles.statusText}>Verifying...</Text>
          </View>
        )}

        {success && (
          <View style={styles.statusContainer}>
            <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
            <Text style={styles.successText}>Verified!</Text>
          </View>
        )}

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {/* Resend */}
        <View style={styles.resendContainer}>
          <Text style={styles.resendText}>Didn&apos;t receive the PIN?</Text>
          {resendTimer > 0 ? (
            <Text style={styles.resendTimerText}>
              Resend in {resendTimer}s
            </Text>
          ) : (
            <Pressable onPress={handleResend} disabled={resendLoading}>
              {resendLoading ? (
                <ActivityIndicator size="small" color={Colors.accent.secondary} />
              ) : (
                <Text style={styles.resendButtonText}>Resend PIN</Text>
              )}
            </Pressable>
          )}
        </View>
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
  backText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    marginBottom: Spacing.xl,
  },
  title: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    lineHeight: Typography.lineHeight.lg,
    marginBottom: Spacing.xxl,
  },
  emailHighlight: {
    color: Colors.accent.secondary,
    fontWeight: Typography.fontWeight.medium as '500',
  },
  pinContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  pinBox: {
    width: 44,
    height: 52,
    borderRadius: 10,
    backgroundColor: Colors.surface.default,
    borderWidth: 1.5,
    borderColor: Colors.border,
    textAlign: 'center',
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    lineHeight: Typography.lineHeight.xl,
  },
  pinBoxFilled: {
    borderColor: Colors.accent.primary,
    backgroundColor: Colors.surface.elevated,
  },
  pinBoxError: {
    borderColor: Colors.error,
  },
  pinBoxSuccess: {
    borderColor: Colors.success,
    backgroundColor: Colors.surface.elevated,
  },
  statusContainer: {
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  statusText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
  },
  successText: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.success,
  },
  errorText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.error,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  resendContainer: {
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  resendText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
  },
  resendTimerText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
  },
  resendButtonText: {
    fontSize: Typography.fontSize.md,
    color: Colors.accent.secondary,
    fontWeight: Typography.fontWeight.semibold as '600',
  },
});
