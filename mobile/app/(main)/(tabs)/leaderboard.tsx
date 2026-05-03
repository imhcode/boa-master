// ============================================================
// BY ONE AYO -- Leaderboard Screen
// Global weekly rankings (empty state placeholder)
// ============================================================

import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';

// Placeholder leaderboard data
const PLACEHOLDER_ENTRIES = [
  { rank: 1, username: 'DebateKing', avgScore: 92, badge: '🥇' },
  { rank: 2, username: 'LogicLord', avgScore: 88, badge: '🥈' },
  { rank: 3, username: 'ThinkTank', avgScore: 85, badge: '🥉' },
];

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing.xxl }]}>
      <Text style={styles.title}>Leaderboard</Text>
      <Text style={styles.subtitle}>Global Weekly Rankings</Text>

      {/* Category Tabs */}
      <View style={styles.tabRow}>
        <View style={[styles.tab, styles.tabActive]}>
          <Text style={styles.tabText}>Avg Score</Text>
        </View>
        <View style={styles.tab}>
          <Text style={[styles.tabText, styles.tabTextInactive]}>Survive</Text>
        </View>
        <View style={styles.tab}>
          <Text style={[styles.tabText, styles.tabTextInactive]}>Allies</Text>
        </View>
      </View>

      {/* Placeholder Rankings */}
      {PLACEHOLDER_ENTRIES.map((entry) => (
        <View key={entry.rank} style={styles.entryRow}>
          <Text style={styles.rankBadge}>{entry.badge}</Text>
          <View style={styles.entryInfo}>
            <Text style={styles.entryName}>{entry.username}</Text>
            <Text style={styles.entryScore}>Avg: {entry.avgScore}</Text>
          </View>
        </View>
      ))}

      {/* Coming Soon */}
      <View style={styles.comingSoon}>
        <Text style={styles.comingSoonText}>
          Live leaderboard coming soon — start debating to rank up!
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  title: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
    marginBottom: Spacing.lg,
  },
  tabRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  tab: {
    flex: 1,
    backgroundColor: Colors.surface.default,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tabActive: {
    backgroundColor: Colors.surface.elevated,
    borderColor: Colors.accent.primary,
  },
  tabText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
    fontWeight: Typography.fontWeight.medium as '500',
  },
  tabTextInactive: {
    color: Colors.text.muted,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.default,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rankBadge: {
    fontSize: 24,
    marginRight: Spacing.md,
  },
  entryInfo: {
    flex: 1,
  },
  entryName: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  entryScore: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
    marginTop: 2,
  },
  comingSoon: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
  },
  comingSoonText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    paddingHorizontal: Spacing.xl,
    lineHeight: Typography.lineHeight.lg,
  },
});
