// ============================================================
// BY ONE AYO -- History Screen
// Past debate sessions with results and replay
// Fetches from server API with pagination & pull-to-refresh
// ============================================================

import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import { useHistory, type HistoryDebate } from '../../../src/hooks/useHistory';

// ─── Color Maps ─────────────────────────────────────────────

const outcomeColors: Record<string, string> = {
  WIN: '#22c55e',
  LOSE: '#ef4444',
  GIVE_UP: '#6b7280',
  STALEMATE: '#eab308',
};

const gradeColors: Record<string, string> = {
  S: '#fbbf24',
  A: '#8b5cf6',
  B: '#3b82f6',
  C: '#6b7280',
  D: '#f97316',
  F: '#ef4444',
};

// ─── Helpers ────────────────────────────────────────────────

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getGrade(debate: HistoryDebate): string {
  if (!debate.score) return '—';
  const total = debate.score.logic + debate.score.defense + debate.score.consistency;
  if (total >= 90) return 'S';
  if (total >= 75) return 'A';
  if (total >= 60) return 'B';
  if (total >= 45) return 'C';
  if (total >= 30) return 'D';
  return 'F';
}

function getOutcome(debate: HistoryDebate): string {
  if (!debate.agents || debate.agents.length === 0) return 'ENDED';
  const hasNegative = debate.agents.some((a) => a.alignment < -50);
  const hasPositive = debate.agents.some((a) => a.alignment >= 50);
  if (hasPositive && !hasNegative) return 'WIN';
  if (hasNegative && !hasPositive) return 'LOSE';
  return 'STALEMATE';
}

function getModeLabel(mode: string): string {
  switch (mode) {
    case '1v1': return '1v1';
    case '1v2': return '1v2';
    case '2v2': return '2v2';
    default: return mode;
  }
}

// ─── Components ─────────────────────────────────────────────

function HistoryCard({ item }: { item: HistoryDebate }) {
  const grade = getGrade(item);
  const outcome = getOutcome(item);

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push(`/(main)/replay/${item.id}`)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          <View style={styles.outcomeBadge}>
            <Text style={[styles.outcomeText, { color: outcomeColors[outcome] || '#6b7280' }]}>
              {outcome}
            </Text>
          </View>
          <Text style={styles.modeBadge}>{getModeLabel(item.mode)}</Text>
        </View>
        <View style={[styles.gradeBadge, { borderColor: gradeColors[grade] || '#6b7280' }]}>
          <Text style={[styles.gradeText, { color: gradeColors[grade] || '#6b7280' }]}>
            {grade}
          </Text>
        </View>
      </View>

      <Text style={styles.topic} numberOfLines={2}>{item.topic}</Text>

      <View style={styles.cardFooter}>
        <Text style={styles.date}>{formatDate(item.startedAt)}</Text>
        <Text style={styles.xp}>+{item.score?.xp ?? 0} XP</Text>
      </View>

      {item.agents && item.agents.length > 0 && (
        <View style={styles.agentRow}>
          {item.agents.slice(0, 4).map((agent, i) => (
            <View key={i} style={styles.agentChip}>
              <Text style={styles.agentDot}>
                {agent.mode === 'ally' ? '🟢' : agent.mode === 'opponent' ? '🔴' : '⚪'}
              </Text>
              <Text style={styles.agentName}>{agent.name}</Text>
            </View>
          ))}
        </View>
      )}

      {item.score && (
        <View style={styles.scoreRow}>
          <View style={styles.scoreItem}>
            <Text style={styles.scoreLabel}>Logic</Text>
            <Text style={styles.scoreValue}>{item.score.logic}</Text>
          </View>
          <View style={styles.scoreItem}>
            <Text style={styles.scoreLabel}>Defense</Text>
            <Text style={styles.scoreValue}>{item.score.defense}</Text>
          </View>
          <View style={styles.scoreItem}>
            <Text style={styles.scoreLabel}>Consistency</Text>
            <Text style={styles.scoreValue}>{item.score.consistency}</Text>
          </View>
          <View style={styles.scoreItem}>
            <Text style={styles.scoreLabel}>Total</Text>
            <Text style={[styles.scoreValue, styles.scoreTotal]}>{item.score.total}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

function LoadMoreFooter({ loading }: { loading: boolean }) {
  if (!loading) return null;
  return (
    <View style={styles.loadMoreContainer}>
      <ActivityIndicator size="small" color={Colors.accent.primary} />
      <Text style={styles.loadMoreText}>Loading more...</Text>
    </View>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.errorContainer}>
      <Text style={styles.errorEmoji}>⚠️</Text>
      <Text style={styles.errorTitle}>Something went wrong</Text>
      <Text style={styles.errorMessage}>{message}</Text>
      <Pressable style={styles.retryButton} onPress={onRetry}>
        <Text style={styles.retryButtonText}>Try Again</Text>
      </Pressable>
    </View>
  );
}

function EmptyState() {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyEmoji}>📝</Text>
      <Text style={styles.emptyTitle}>No debates yet</Text>
      <Text style={styles.emptyDescription}>
        Your completed debates will appear here with scores and insights.
      </Text>
    </View>
  );
}

// ─── Screen ─────────────────────────────────────────────────

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const {
    debates,
    loading,
    refreshing,
    loadingMore,
    error,
    canLoadMore,
    total,
    refresh,
    loadMore,
    retry,
  } = useHistory();

  // Initial loading state
  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>History</Text>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.accent.primary} />
          <Text style={styles.loadingText}>Loading debates...</Text>
        </View>
      </View>
    );
  }

  // Error state
  if (error && debates.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>History</Text>
        <ErrorState message={error} onRetry={retry} />
      </View>
    );
  }

  // Empty state
  if (debates.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>History</Text>
        <EmptyState />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>History</Text>
      <Text style={styles.subtitle}>{total} debate{total !== 1 ? 's' : ''} completed</Text>

      <FlatList
        data={debates}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <HistoryCard item={item} />}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.xxl }]}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={Colors.accent.primary}
          />
        }
        onEndReached={() => {
          if (canLoadMore && !loadingMore) loadMore();
        }}
        onEndReachedThreshold={0.3}
        ListFooterComponent={<LoadMoreFooter loading={loadingMore} />}
      />
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────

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
    marginBottom: Spacing.lg,
  },
  list: {
    paddingBottom: Spacing.xxl,
  },
  separator: {
    height: Spacing.sm,
  },

  // Loading
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing.xxl,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
  },

  // Error
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing.xxl,
  },
  errorEmoji: {
    fontSize: 48,
    marginBottom: Spacing.lg,
  },
  errorTitle: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  errorMessage: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: Typography.lineHeight.lg,
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  retryButton: {
    backgroundColor: Colors.accent.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: 10,
  },
  retryButtonText: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: '#ffffff',
  },

  // Empty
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

  // Load More
  loadMoreContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  loadMoreText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
  },

  // Card
  card: {
    backgroundColor: Colors.background.secondary,
    borderRadius: 12,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  outcomeBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  outcomeText: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold as '700',
  },
  modeBadge: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: 6,
  },
  gradeBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeText: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.bold as '700',
  },
  topic: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
    lineHeight: Typography.lineHeight.lg,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  date: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
  },
  xp: {
    fontSize: Typography.fontSize.sm,
    color: Colors.accent.primary,
    fontWeight: Typography.fontWeight.semibold as '600',
  },
  agentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
  agentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 8,
  },
  agentDot: {
    fontSize: 10,
    marginRight: 4,
  },
  agentName: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  scoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  scoreItem: {
    alignItems: 'center',
    flex: 1,
  },
  scoreLabel: {
    fontSize: 10,
    color: Colors.text.muted,
    marginBottom: 2,
  },
  scoreValue: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  scoreTotal: {
    color: Colors.accent.primary,
  },
});
