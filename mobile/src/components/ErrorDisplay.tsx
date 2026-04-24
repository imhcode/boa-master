// ============================================================
// BY ONE AYO — ErrorDisplay Component
// Dismissable error banner with type-specific icons, colors,
// messages, and action buttons
// ============================================================

import React, { useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  GestureResponderEvent,
} from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import type { ErrorType } from '../utils/error-handler';
import { isErrorRetryable } from '../utils/error-handler';

// --- Config ---

const AUTO_DISMISS_MS = 5_000;

const ERROR_CONFIG: Record<
  ErrorType,
  { icon: string; color: string; backgroundColor: string; autoDismiss: boolean; actionLabel?: string }
> = {
  network_error: {
    icon: '\u{1F6AA}',       // no entry / network
    color: '#e17055',
    backgroundColor: '#2d1f17',
    autoDismiss: true,
    actionLabel: 'Retry',
  },
  timeout: {
    icon: '\u{23F3}',        // hourglass
    color: '#fdcb6e',
    backgroundColor: '#2d2a17',
    autoDismiss: true,
    actionLabel: 'Retry',
  },
  server_error: {
    icon: '\u{26A0}\u{FE0F}', // warning
    color: '#d63031',
    backgroundColor: '#2d1717',
    autoDismiss: false,
    actionLabel: 'Retry',
  },
  auth_error: {
    icon: '\u{1F512}',       // lock
    color: '#636e72',
    backgroundColor: '#1a1a1a',
    autoDismiss: false,
    actionLabel: 'Sign In',
  },
  rate_limited: {
    icon: '\u{23F0}',        // alarm
    color: '#fdcb6e',
    backgroundColor: '#2d2a17',
    autoDismiss: true,
  },
  not_found: {
    icon: '\u{1F50D}',       // magnifier
    color: '#636e72',
    backgroundColor: '#1a1a1a',
    autoDismiss: true,
  },
  validation_error: {
    icon: '\u{274C}',        // cross mark
    color: '#e17055',
    backgroundColor: '#2d1f17',
    autoDismiss: true,
  },
  unknown: {
    icon: '\u{2753}',        // question mark
    color: '#636e72',
    backgroundColor: '#1a1a1a',
    autoDismiss: false,
    actionLabel: 'Retry',
  },
};

// --- Props ---

export interface ErrorDisplayProps {
  type: ErrorType;
  message?: string;
  onRetry?: () => void;
  onDismiss: () => void;
}

// --- Component ---

export default function ErrorDisplay({ type, message, onRetry, onDismiss }: ErrorDisplayProps) {
  const { colors } = useTheme();
  const config = ERROR_CONFIG[type];
  const slideAnim = useRef(new Animated.Value(-100)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Animate in on mount
  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start();

    // Auto-dismiss for warnings
    if (config.autoDismiss) {
      timerRef.current = setTimeout(onDismiss, AUTO_DISMISS_MS);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [config.autoDismiss, onDismiss, slideAnim]);

  const handleDismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    Animated.timing(slideAnim, {
      toValue: -100,
      duration: 200,
      useNativeDriver: true,
    }).start(() => onDismiss());
  }, [onDismiss, slideAnim]);

  const handleRetry = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    onRetry?.();
    onDismiss();
  }, [onRetry, onDismiss]);

  const canRetry = isErrorRetryable(type);

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: config.backgroundColor,
          borderBottomColor: config.color,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={handleDismiss}
        style={styles.touchArea}
      >
        <View style={styles.content}>
          <Text style={styles.icon}>{config.icon}</Text>

          <View style={styles.textContainer}>
            <Text style={[styles.title, { color: config.color }]}>
              {formatTitle(type)}
            </Text>
            <Text style={[styles.message, { color: colors.text.secondary }]}>
              {message}
            </Text>
          </View>

          {canRetry && onRetry && (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={(e: GestureResponderEvent) => {
                e.stopPropagation();
                handleRetry();
              }}
              style={[styles.retryButton, { borderColor: config.color }]}
            >
              <Text style={[styles.retryText, { color: config.color }]}>
                {config.actionLabel ?? 'Retry'}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            activeOpacity={0.5}
            onPress={(e: GestureResponderEvent) => {
              e.stopPropagation();
              handleDismiss();
            }}
            style={styles.closeButton}
          >
            <Text style={[styles.closeText, { color: colors.text.muted }]}>
              {'\u{2715}'}
            </Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

// --- Helpers ---

function formatTitle(type: ErrorType): string {
  const titles: Record<ErrorType, string> = {
    network_error: 'No Connection',
    timeout: 'Timed Out',
    server_error: 'Server Error',
    auth_error: 'Auth Required',
    rate_limited: 'Slow Down',
    not_found: 'Not Found',
    validation_error: 'Invalid Input',
    unknown: 'Error',
  };
  return titles[type];
}

// --- Styles ---

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    borderBottomWidth: 2,
    paddingTop: 8,
    paddingBottom: 8,
  },
  touchArea: {
    paddingHorizontal: 16,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  icon: {
    fontSize: 20,
    width: 28,
    textAlign: 'center',
  },
  textContainer: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  message: {
    fontSize: 12,
    lineHeight: 16,
  },
  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  retryText: {
    fontSize: 12,
    fontWeight: '600',
  },
  closeButton: {
    padding: 4,
  },
  closeText: {
    fontSize: 16,
  },
});
