// ============================================================
// BY ONE AYO -- Main Tab Layout
// Bottom tabs: Debate, History, Leaderboard, Profile
// ============================================================

import { router } from 'expo-router';
import { Tabs } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { useEffect } from 'react';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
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

// ─── TabIcon ──────────────────────────────────────────────

function TabIcon({
  label,
  focused,
  activeIcon,
  inactiveIcon,
}: {
  label: string;
  focused: boolean;
  activeIcon: string;
  inactiveIcon: string;
}) {
  return (
    <Text
      style={{
        fontSize: 20,
        marginBottom: Spacing.xs,
      }}
    >
      {focused ? activeIcon : inactiveIcon}
    </Text>
  );
}

// ─── Main Layout ──────────────────────────────────────────

export default function MainTabLayout() {
  return (
    <AuthGuard>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: Colors.background.secondary,
            borderTopColor: Colors.border,
            borderTopWidth: 1,
            paddingTop: Spacing.sm,
            paddingBottom: Spacing.md,
            height: 60 + Spacing.sm + Spacing.md,
          },
          tabBarActiveTintColor: Colors.accent.primary,
          tabBarInactiveTintColor: Colors.text.muted,
          tabBarLabelStyle: {
            fontSize: Typography.fontSize.xs,
            fontWeight: Typography.fontWeight.medium as '500',
          },
        }}
      >
        <Tabs.Screen
          name="debate"
          options={{
            title: 'Debate',
            tabBarIcon: ({ focused }) => (
              <TabIcon
                label="Debate"
                focused={focused}
                activeIcon="[💬]"
                inactiveIcon="💬"
              />
            ),
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: 'History',
            tabBarIcon: ({ focused }) => (
              <TabIcon
                label="History"
                focused={focused}
                activeIcon="[📝]"
                inactiveIcon="📝"
              />
            ),
          }}
        />
        <Tabs.Screen
          name="leaderboard"
          options={{
            title: 'Ranks',
            tabBarIcon: ({ focused }) => (
              <TabIcon
                label="Ranks"
                focused={focused}
                activeIcon="[🏆]"
                inactiveIcon="🏆"
              />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ focused }) => (
              <TabIcon
                label="Profile"
                focused={focused}
                activeIcon="[👤]"
                inactiveIcon="👤"
              />
            ),
          }}
        />
        <Tabs.Screen
          name="replay"
          options={{
            tabBarStyle: { display: 'none' },
          }}
        />
        <Tabs.Screen
          name="idea-input"
          options={{
            tabBarStyle: { display: 'none' },
          }}
        />
        <Tabs.Screen
          name="persona-select"
          options={{
            tabBarStyle: { display: 'none' },
          }}
        />
        <Tabs.Screen
          name="result"
          options={{
            tabBarStyle: { display: 'none' },
          }}
        />
      </Tabs>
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
