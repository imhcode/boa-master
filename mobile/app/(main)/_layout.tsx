// ============================================================
// BY ONE AYO -- Main Tab Layout
// Bottom tabs: Debate, History, Leaderboard, Profile
// ============================================================

import { Tabs } from 'expo-router';
import { Text } from 'react-native';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';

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

export default function MainTabLayout() {
  return (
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
              activeIcon="⚔️"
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
              activeIcon="📋"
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
              activeIcon="🏆"
              inactiveIcon="📊"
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
              activeIcon="👤"
              inactiveIcon="👤"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="persona-select"
        options={{
          href: null, // Hidden from tab bar, accessed programmatically
        }}
      />
      <Tabs.Screen
        name="result"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="replay"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
