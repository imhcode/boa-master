// ============================================================
// BY ONE AYO -- Main Layout (Stack)
// Root navigator for authenticated area
// Tabs live inside (tabs)/ route group
// ============================================================

import { router } from 'expo-router';
import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useEffect } from 'react';

import Colors from '../../src/theme/colors';
import { useAuthStore } from '../../src/store/authStore';

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isChecking, hydrate } = useAuthStore();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  if (isChecking) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.accent.primary} />
      </View>
    );
  }

  // Redirect if not authenticated
  if (!isAuthenticated) {
    router.replace('/(auth)/login');
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.accent.primary} />
      </View>
    );
  }

  return <>{children}</>;
}

// ─── Main Layout ──────────────────────────────────────────

export default function MainLayout() {
  return (
    <AuthGuard>
      <Stack screenOptions={{ headerShown: false }}>
        {/* Tab navigator (Debate, History, Ranks, Profile) */}
        <Stack.Screen name="(tabs)" />

        {/* Modal-like screens (no tab bar) */}
        <Stack.Screen
          name="idea-input"
          options={{ presentation: 'card' }}
        />
        <Stack.Screen
          name="persona-select"
          options={{ presentation: 'card' }}
        />
        <Stack.Screen
          name="debate/[id]"
          options={{ presentation: 'card', gestureEnabled: false }}
        />
        <Stack.Screen
          name="replay/[id]"
          options={{ presentation: 'card' }}
        />
        <Stack.Screen
          name="result/[id]"
          options={{ presentation: 'card' }}
        />
      </Stack>
    </AuthGuard>
  );
}

// ─── Styles ───────────────────────────────────────────────

const styles = {
  loadingContainer: {
    flex: 1,
    backgroundColor: Colors.background.primary,
    alignItems: 'center',
    justifyContent: 'center',
  } as const,
};
