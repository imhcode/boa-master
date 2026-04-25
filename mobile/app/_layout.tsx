// ============================================================
// BY ONE AYO -- Root Layout
// expo-router root layout with providers, theme support,
// error boundary, and network status
// ============================================================

import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorBoundary } from '../src/components/ErrorBoundary';
import NetworkStatus from '../src/components/NetworkStatus';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';
import { TutorialProvider } from '../src/contexts/TutorialContext';
import { useDebateStore } from '../src/store/debateStoreEnhanced';

function ThemedApp() {
  const { isDark, colors } = useTheme();
  const isConnected = useDebateStore((s) => s.isConnected);

  return (
    <View style={[styles.root, { backgroundColor: colors.background.primary }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.background.primary} />
      <NetworkStatus isConnected={isConnected} />
      <Slot />
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => {
    // Pre-warm gesture handler
  }, []);

  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <ThemeProvider>
            <TutorialProvider>
              <ThemedApp />
            </TutorialProvider>
          </ThemeProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  root: {
    flex: 1,
  },
});
