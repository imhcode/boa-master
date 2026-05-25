// ============================================================
// BY ONE AYO -- History Screen
// Past debate sessions with results and replay
// Fetches from server API with pagination & pull-to-refresh
// ============================================================

import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import Stitch from '../../../src/theme/stitch';
import Spacing from '../../../src/theme/spacing';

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

const outcomeIcons: Record<string, keyof typeof Ionicons.glyphMap> = {
  WIN: 'trophy-outline',
  LOSE: 'close-circle-outline',
  GIVE_UP: 'exit-outline',
  STALEMATE: 'remove-circle-outline',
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
      style={s.card}
      onPress={() => router.push(`/(main)/replay/${item.id}`)}
    >
      <View style={s.cardHeader}>
        <View style={s.cardHeaderLeft}>
          <View style={s.outcomeBadge}>
            <Ionicons
              name={outcomeIcons[outcome] || 'ellipse-outline'}
              size={14}
              color={outcomeColors[outcome] || '#6b7280'}
            />
            <Text style={[s.outcomeText, { color: outcomeColors[outcome] || '#6b7280' }]}>
              {outcome}
            </Text>
          </View>
          <Text style={s.modeBadge}>{getModeLabel(item.mode)}</Text>
        </View>
        <View style={[s.gradeBadge, { borderColor: gradeColors[grade] || '#6b7280' }]}>
          <Text style={[s.gradeText, { color: gradeColors[grade] || '#6b7280' }]}>
            {grade}
          </Text>
        </View>
      </View>

      <Text style={s.topic} numberOfLines={2}>{item.topic}</Text>

      <View style={s.cardFooter}>
        <Text style={s.date}>{formatDate(item.startedAt)}</Text>
        <Text style={s.xp}>+{item.score?.xp ?? 0} XP</Text>
      </View>

      {item.agents && item.agents.length > 0 && (
        <View style={s.agentRow}>
          {item.agents.slice(0, 4).map((agent, i) => (
            <View key={i} style={s.agentChip}>
              <Ionicons
                name={
                  agent.mode === 'ally' ? 'shield-checkmark' :
                  agent.mode === 'opponent' ? 'flash' :
                  'ellipse-outline'
                }
                size={10}
                color={
                  agent.mode === 'ally' ? '#22c55e' :
                  agent.mode === 'opponent' ? '#ef4444' :
                  '#6b7280'
                }
              />
              <Text style={s.agentName}>{agent.name}</Text>
            </View>
          ))}
        </View>
      )}

      {item.score && (
        <View style={s.scoreRow}>
          <View style={s.scoreItem}>
            <Text style={s.scoreLabel}>Logic</Text>
            <Text style={s.scoreValue}>{item.score.logic}</Text>
          </View>
          <View style={s.scoreItem}>
            <Text style={s.scoreLabel}>Defense</Text>
            <Text style={s.scoreValue}>{item.score.defense}</Text>
          </View>
          <View style={s.scoreItem}>
            <Text style={s.scoreLabel}>Consistency</Text>
            <Text style={s.scoreValue}>{item.score.consistency}</Text>
          </View>
          <View style={s.scoreItem}>
            <Text style={s.scoreLabel}>Total</Text>
            <Text style={[s.scoreValue, s.scoreTotal]}>{item.score.total}</Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

function LoadMoreFooter({ loading }: { loading: boolean }) {
  if (!loading) return null;
  return (
    <View style={s.loadMoreContainer}>
      <ActivityIndicator size="small" color={Stitch.primary.container} />
      <Text style={s.loadMoreText}>Loading more...</Text>
    </View>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={s.errorContainer}>
      <Ionicons name="alert-circle-outline" size={56} color={Stitch.error.default} />
      <Text style={s.errorTitle}>Something went wrong</Text>
      <Text style={s.errorMessage}>{message}</Text>
      <Pressable style={s.retryButton} onPress={onRetry}>
        <Text style={s.retryButtonText}>Try Again</Text>
      </Pressable>
    </View>
  );
}

function EmptyState() {
  return (
    <View style={s.emptyState}>
      <Ionicons name="library-outline" size={56} color={Stitch.text.outline} />
      <Text style={s.emptyTitle}>No debates yet</Text>
      <Text style={s.emptyDescription}>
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
      <View style={s.container}>
        <Text style={s.title}>History</Text>
        <View style={s.loadingContainer}>
          <ActivityIndicator size="large" color={Stitch.primary.container} />
          <Text style={s.loadingText}>Loading debates...</Text>
        </View>
      </View>
    );
  }

  // Error state
  if (error && debates.length === 0) {
    return (
      <View style={s.container}>
        <Text style={s.title}>History</Text>
        <ErrorState message={error} onRetry={retry} />
      </View>
    );
  }

  // Empty state
  if (debates.length === 0) {
    return (
      <View style={s.container}>
        <Text style={s.title}>History</Text>
        <EmptyState />
      </View>
    );
  }

  return (
    <View style={s.container}>
      <Text style={s.title}>History</Text>
      <Text style={s.subtitle}>{total} debate{total !== 1 ? 's' : ''} completed</Text>

      <FlatList
        data={debates}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <HistoryCard item={item} />}
        contentContainerStyle={[s.list, { paddingBottom: insets.bottom + Spacing.xxl }]}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={s.separator} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={Stitch.primary.container}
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

const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Stitch.bg.base,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: Stitch.text.onBackground,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    fontSize: 14,
    color: Stitch.text.outline,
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
    fontSize: 14,
    color: Stitch.text.outline,
  },

  // Error
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing.xxl,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Stitch.text.onBackground,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  errorMessage: {
    fontSize: 14,
    color: Stitch.text.outline,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  retryButton: {
    backgroundColor: Stitch.primary.container,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: 10,
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },

  // Empty
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing.xxl,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Stitch.text.onBackground,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  emptyDescription: {
    fontSize: 14,
    color: Stitch.text.outline,
    textAlign: 'center',
    lineHeight: 22,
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
    fontSize: 12,
    color: Stitch.text.outline,
  },

  // Card
  card: {
    backgroundColor: Stitch.glass.bg,
    borderRadius: 12,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Stitch.glass.border,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  outcomeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modeBadge: {
    fontSize: 11,
    color: Stitch.text.outline,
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
    fontSize: 14,
    fontWeight: '700',
  },
  topic: {
    fontSize: 14,
    color: Stitch.text.onBackground,
    marginBottom: Spacing.sm,
    lineHeight: 20,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  date: {
    fontSize: 11,
    color: Stitch.text.outline,
  },
  xp: {
    fontSize: 12,
    color: Stitch.primary.container,
    fontWeight: '600',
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
    gap: 4,
  },
  agentName: {
    fontSize: 11,
    color: Stitch.text.outline,
  },
  scoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Stitch.glass.border,
  },
  scoreItem: {
    alignItems: 'center',
    flex: 1,
  },
  scoreLabel: {
    fontSize: 10,
    color: Stitch.text.outline,
    marginBottom: 2,
  },
  scoreValue: {
    fontSize: 13,
    fontWeight: '600',
    color: Stitch.text.onBackground,
  },
  scoreTotal: {
    color: Stitch.primary.container,
  },
});
