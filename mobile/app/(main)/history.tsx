// ============================================================
// BY ONE AYO -- History Screen
// Past debate sessions with results (empty state placeholder)
// ============================================================

import { Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { useDebateStore } from '../../src/store/debateStore';

export default function HistoryScreen() {
  const { debates } = useDebateStore();

  if (debates.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>History</Text>
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>📝</Text>
          <Text style={styles.emptyTitle}>No debates yet</Text>
          <Text style={styles.emptyDescription}>
            Your completed debates will appear here with scores and insights.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>History</Text>
      <Text style={styles.subtitle}>{debates.length} debates completed</Text>

      {/* Placeholder list — will be populated with real data */}
      <View style={styles.emptyState}>
        <Text style={styles.emoji}>📋</Text>
        <Text style={styles.emptyTitle}>Coming Soon</Text>
        <Text style={styles.emptyDescription}>
          Debate history with replays and score cards will be available here.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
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
    marginBottom: Spacing.xl,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing.xxl,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: Spacing.lg,
  },
  emoji: {
    fontSize: 48,
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  emptyDescription: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: Typography.lineHeight.lg,
    paddingHorizontal: Spacing.xl,
  },
});
