// ============================================================
// BY ONE AYO -- Debate Result Screen
// Shows scores, insights, and highlights after a debate ends
// Route: /debate/[id]
// ============================================================

import { useLocalSearchParams, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { useDebateStore } from '../../src/store/debateStore';

export default function DebateResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { debates } = useDebateStore();

  // Find debate by ID (placeholder — in production this fetches from API)
  const debate = debates.find((d) => d.id === id);

  if (!debate) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>🔍</Text>
          <Text style={styles.emptyTitle}>Debate Not Found</Text>
          <Text style={styles.emptyDescription}>
            This debate result could not be loaded.
          </Text>
          <Pressable
            style={styles.backButton}
            onPress={() => router.replace('/(main)')}
          >
            <Text style={styles.backButtonText}>Back to Home</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const result = debate.result;

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerLabel}>Debate Complete</Text>
          <Text style={styles.ideaText} numberOfLines={2}>
            "{debate.idea}"
          </Text>
        </View>

        {/* Score Cards */}
        <View style={styles.scoreRow}>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreValue}>
              {result?.logic ?? '--'}
            </Text>
            <Text style={styles.scoreLabel}>Logic</Text>
          </View>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreValue}>
              {result?.defense ?? '--'}
            </Text>
            <Text style={styles.scoreLabel}>Defense</Text>
          </View>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreValue}>
              {result?.consistency ?? '--'}
            </Text>
            <Text style={styles.scoreLabel}>Consistency</Text>
          </View>
        </View>

        {/* XP Earned */}
        {result && (
          <View style={styles.xpBanner}>
            <Text style={styles.xpText}>+{result.xp} XP Earned</Text>
          </View>
        )}

        {/* Insights */}
        {result?.insight && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Insights</Text>

            <View style={styles.insightCard}>
              <Text style={styles.insightLabel}>Strongest Argument</Text>
              <Text style={styles.insightText}>
                {result.insight.strongestArgument}
              </Text>
            </View>

            <View style={styles.insightCard}>
              <Text style={styles.insightLabel}>Weakest Argument</Text>
              <Text style={styles.insightText}>
                {result.insight.weakestArgument}
              </Text>
            </View>

            <View style={styles.insightCard}>
              <Text style={styles.insightLabel}>Emotional Spike</Text>
              <Text style={styles.insightText}>
                Peak tension: {result.insight.emotionalSpike}
              </Text>
            </View>
          </View>
        )}

        {/* Highlights */}
        {result?.highlights && result.highlights.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Highlights</Text>
            {result.highlights.map((highlight, i) => (
              <View key={i} style={styles.highlightRow}>
                <Text style={styles.highlightBullet}>🎬</Text>
                <Text style={styles.highlightText}>{highlight}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Actions */}
        <View style={styles.actions}>
          <Pressable
            style={styles.primaryButton}
            onPress={() => router.replace('/(main)')}
          >
            <Text style={styles.primaryButtonText}>Back to Home</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Replay Debate</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  emptyEmoji: {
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
    marginBottom: Spacing.xl,
  },
  backButton: {
    backgroundColor: Colors.accent.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: 12,
  },
  backButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  headerLabel: {
    fontSize: Typography.fontSize.sm,
    color: Colors.accent.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: Spacing.sm,
  },
  ideaText: {
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
    fontWeight: Typography.fontWeight.medium as '500',
    lineHeight: Typography.lineHeight.xl,
  },
  scoreRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  scoreCard: {
    flex: 1,
    backgroundColor: Colors.surface.default,
    borderRadius: 12,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  scoreValue: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.accent.primary,
  },
  scoreLabel: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  xpBanner: {
    backgroundColor: Colors.surface.elevated,
    marginHorizontal: Spacing.lg,
    padding: Spacing.md,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.success,
    marginBottom: Spacing.lg,
  },
  xpText: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.success,
  },
  section: {
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  insightCard: {
    backgroundColor: Colors.surface.default,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  insightLabel: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.xs,
  },
  insightText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    lineHeight: Typography.lineHeight.md,
  },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  highlightBullet: {
    fontSize: 16,
  },
  highlightText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    flex: 1,
    lineHeight: Typography.lineHeight.md,
  },
  actions: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  primaryButton: {
    backgroundColor: Colors.accent.primary,
    paddingVertical: Spacing.md,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  primaryButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  secondaryButton: {
    backgroundColor: Colors.surface.default,
    paddingVertical: Spacing.md,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  secondaryButtonText: {
    fontSize: Typography.fontSize.lg,
    color: Colors.text.secondary,
  },
});
