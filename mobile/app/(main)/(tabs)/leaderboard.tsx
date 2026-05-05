// ============================================================
// BY ONE AYO -- Leaderboard Screen
// Global weekly/all-time rankings with category filter
// ============================================================

import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import apiClient from '../../../src/utils/api';

// ── Types ──────────────────────────────────────────────────────

type LeaderboardPeriod = 'weekly' | 'allTime';
type LeaderboardCategory = 'score' | 'survive' | 'debates';

interface LeaderboardEntry {
  rank: number;
  displayName: string;
  totalScore: number;
  debatesCompleted: number;
  avgScore: number;
  longestSurvive: number;
  xp: number;
  level: number;
}

interface LeaderboardResponse {
  period: LeaderboardPeriod;
  category: LeaderboardCategory;
  entries: LeaderboardEntry[];
  updatedAt: string;
}

// ── Config ─────────────────────────────────────────────────────

const PERIOD_TABS: { key: LeaderboardPeriod; label: string }[] = [
  { key: 'weekly', label: 'Weekly' },
  { key: 'allTime', label: 'All Time' },
];

const CATEGORY_TABS: { key: LeaderboardCategory; label: string }[] = [
  { key: 'score', label: 'Score' },
  { key: 'survive', label: 'Survive' },
  { key: 'debates', label: 'Debates' },
];

const RANK_BADGES = ['🥇', '🥈', '🥉'];

// ── Component ──────────────────────────────────────────────────

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();

  const [period, setPeriod] = useState<LeaderboardPeriod>('weekly');
  const [category, setCategory] = useState<LeaderboardCategory>('score');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // ── Fetch ───────────────────────────────────────────────────

  const fetchLeaderboard = useCallback(async () => {
    try {
      setError(null);
      const { data } = await apiClient.get<LeaderboardResponse>(
        `/leaderboard?period=${period}&category=${category}&limit=20`,
        { skipAuth: true, timeout: 10000 },
      );
      setEntries(data.entries);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load leaderboard';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period, category]);

  useEffect(() => {
    setLoading(true);
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  // ── Tab Handlers ────────────────────────────────────────────

  const handlePeriodChange = (p: LeaderboardPeriod) => {
    if (p !== period) {
      setPeriod(p);
    }
  };

  const handleCategoryChange = (c: LeaderboardCategory) => {
    if (c !== category) {
      setCategory(c);
    }
  };

  // ── Render ──────────────────────────────────────────────────

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing.xxl }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent.primary} />
      }
    >
      <Text style={styles.title}>Leaderboard</Text>

      {/* Period Tabs */}
      <View style={styles.tabRow}>
        {PERIOD_TABS.map((tab) => (
          <View
            key={tab.key}
            style={[styles.tab, period === tab.key && styles.tabActive]}
            onTouchEnd={() => handlePeriodChange(tab.key)}
          >
            <Text style={[styles.tabText, period !== tab.key && styles.tabTextInactive]}>
              {tab.label}
            </Text>
          </View>
        ))}
      </View>

      {/* Category Tabs */}
      <View style={styles.tabRow}>
        {CATEGORY_TABS.map((tab) => (
          <View
            key={tab.key}
            style={[styles.tab, category === tab.key && styles.tabActive]}
            onTouchEnd={() => handleCategoryChange(tab.key)}
          >
            <Text style={[styles.tabText, category !== tab.key && styles.tabTextInactive]}>
              {tab.label}
            </Text>
          </View>
        ))}
      </View>

      {/* Content */}
      {loading ? (
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={Colors.accent.primary} />
          <Text style={styles.statusText}>Loading rankings...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContent}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
          <Text style={styles.statusText} onPress={fetchLeaderboard}>
            Tap to retry
          </Text>
        </View>
      ) : entries.length === 0 ? (
        <View style={styles.centerContent}>
          <Text style={styles.emptyEmoji}>🏆</Text>
          <Text style={styles.emptyText}>No rankings yet</Text>
          <Text style={styles.emptySubtext}>
            Start debating to claim the top spot!
          </Text>
        </View>
      ) : (
        entries.map((entry) => (
          <View key={entry.rank} style={styles.entryRow}>
            <Text style={styles.rankBadge}>
              {entry.rank <= 3 ? RANK_BADGES[entry.rank - 1] : `#${entry.rank}`}
            </Text>
            <View style={styles.entryInfo}>
              <View style={styles.nameRow}>
                <Text style={styles.entryName}>{entry.displayName}</Text>
                <Text style={styles.levelBadge}>Lv.{entry.level}</Text>
              </View>
              <View style={styles.statsRow}>
                <Text style={styles.entryStat}>Score: {entry.totalScore}</Text>
                <Text style={styles.entryStat}>Avg: {entry.avgScore}</Text>
                <Text style={styles.entryStat}>Debates: {entry.debatesCompleted}</Text>
              </View>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

// ── Styles ─────────────────────────────────────────────────────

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
    marginBottom: Spacing.lg,
  },

  // Tabs
  tabRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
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

  // Center states (loading/error/empty)
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
  },
  statusText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
    marginTop: Spacing.sm,
  },
  errorText: {
    fontSize: Typography.fontSize.md,
    color: Colors.error,
    textAlign: 'center',
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  emptyText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
  },
  emptySubtext: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
  },

  // Entry rows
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
    width: 40,
    textAlign: 'center',
  },
  entryInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: 2,
  },
  entryName: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  levelBadge: {
    fontSize: Typography.fontSize.xs,
    color: Colors.accent.secondary,
    fontWeight: Typography.fontWeight.bold as '700',
    backgroundColor: Colors.surface.elevated,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  entryStat: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
  },
});
