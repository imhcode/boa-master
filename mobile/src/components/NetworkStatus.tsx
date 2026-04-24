// ============================================================
// BY ONE AYO — NetworkStatus Component
// Animated status bar shown when WebSocket is disconnected
// ============================================================

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';

// --- Props ---

export interface NetworkStatusProps {
  /** Whether the socket is currently connected */
  isConnected: boolean;
  /** Whether reconnect attempts have been exhausted */
  needsManualReconnect?: boolean;
  /** Number of messages queued while disconnected */
  queuedCount?: number;
  /** Callback when user taps to manually reconnect */
  onReconnect?: () => void;
  /** Current retry attempt number */
  retryCount?: number;
  /** Max retry attempts */
  maxRetries?: number;
}

// --- Component ---

export default function NetworkStatus({
  isConnected,
  needsManualReconnect,
  queuedCount = 0,
  onReconnect,
  retryCount = 0,
  maxRetries = 10,
}: NetworkStatusProps) {
  const { colors } = useTheme();
  const slideAnim = useRef(new Animated.Value(-60)).current;

  // Animate in/out based on connection status
  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: isConnected ? -60 : 0,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [isConnected, slideAnim]);

  // Don't render if connected
  if (isConnected) return null;

  const subtitle = needsManualReconnect
    ? 'Connection lost. Tap to reconnect.'
    : queuedCount > 0
      ? `Reconnecting... (${queuedCount} message${queuedCount > 1 ? 's' : ''} queued)`
      : 'Reconnecting...';

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: colors.background.secondary,
          borderBottomColor: colors.border,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.content}>
        <View style={styles.dotContainer}>
          <View
            style={[
              styles.dot,
              { backgroundColor: needsManualReconnect ? colors.error : colors.warning },
            ]}
          />
        </View>

        <View style={styles.textContainer}>
          <Text style={[styles.title, { color: colors.text.primary }]}>
            {needsManualReconnect ? 'Disconnected' : 'No Connection'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.text.muted }]}>
            {subtitle}
          </Text>
        </View>

        {!needsManualReconnect && (
          <Text style={[styles.retryInfo, { color: colors.text.muted }]}>
            {retryCount}/{maxRetries}
          </Text>
        )}
      </View>
    </Animated.View>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 90,
    borderBottomWidth: 1,
    paddingTop: 8,
    paddingBottom: 8,
    paddingHorizontal: 16,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dotContainer: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  textContainer: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 11,
    lineHeight: 14,
  },
  retryInfo: {
    fontSize: 12,
    fontWeight: '500',
    fontFamily: 'monospace',
  },
});
