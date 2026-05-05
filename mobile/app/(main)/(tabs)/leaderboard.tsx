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
  Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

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

const PERIOD_TABS: { key: LeaderboardPeriod; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'weekly', label: 'Weekly', icon: 'calendar-outline' },
  { key: 'allTime', label: 'All Time', icon: 'infinite-outline' },
];

const CATEGORY_TABS: { key: LeaderboardCategory; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'score', label: 'Score', icon: 'star-outline' },
  { key: 'survive', label: 'Survive', icon: 'shield-outline' },
  { key: 'debates', label: 'Debates', icon: 'chatbubbles-outline' },
];

const RANK_ICONS: { name: keyof typeof Ionicons.glyphMap; color: string }[] = [
  { name: 'trophy', color: '#FFD700' },   // gold
  { name: 'medal', color: '#C0C0C0' },     // silver
  { name: 'medal-outline', color: '#CD7F32' }, // bronze
];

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

  // ── Render ──────────────────────────────────────────────────

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing.xxl }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent.primary} />
      }
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <Ionicons name="trophy" size={24} color={Colors.warning} />
        <Text style={styles.title}>Leaderboard</Text>
      </View>

      {/* Period Tabs */}
      <View style={styles.tabRow}>
        {PERIOD_TABS.map((tab) => (
          <Pressable
            key={tab.key}
            style={[styles.tab, period === tab.key && styles.tabActive]}
            onPress={() => setPeriod(tab.key)}
          >
            <Ionicons
              name={tab.icon}
              size={14}
              color={period === tab.key ? Colors.text.primary : Colors.text.muted}
              style={{ marginRight: 4 }}
            />
            <Text style={[styles.tabText, period !== tab.key && styles.tabTextInactive]}>
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Category Tabs */}
      <View style={styles.tabRow}>
        {CATEGORY_TABS.map((tab) => (
          <Pressable
            key={tab.key}
            style={[styles.tab, category === tab.key && styles.tabActive]}
            onPress={() => setCategory(tab.key)}
          >
            <Ionicons
              name={tab.icon}
              size={14}
              color={category === tab.key ? Colors.text.primary : Colors.text.muted}
              style={{ marginRight: 4 }}
            />
            <Text style={[styles.tabText, category !== tab.key && styles.tabTextInactive]}>
              {tab.label}
            </Text>
          </Pressable>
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
          <Ionicons name="alert-circle-outline" size={40} color={Colors.error} />
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={fetchLeaderboard} style={styles.retryButton}>
            <Ionicons name="refresh" size={16} color={Colors.accent.primary} style={{ marginRight: 4 }} />
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : entries.length === 0 ? (
        <View style={styles.centerContent}>
          <Ionicons name="trophy-outline" size={48} color={Colors.text.muted} />
          <Text style={styles.emptyText}>No rankings yet</Text>
          <Text style={styles.emptySubtext}>
            Start debating to claim the top spot!
          </Text>
        </View>
      ) : (
        entries.map((entry) => (
          <View key={entry.rank} style={styles.entryRow}>
            {/* Rank */}
            {entry.rank <= 3 ? (
              <View style={styles.rankIconWrap}>
                <Ionicons name={RANK_ICONS[entry.rank - 1].name} size={22} color={RANK_ICONS[entry.rank - 1].color} />
              </View>
            ) : (
              <View style={styles.rankIconWrap}>
                <Text style={styles.rankText}>#{entry.rank}</Text>
              </View>
            )}
            {/* Info */}
            <View style={styles.entryInfo}>
              <View style={styles.nameRow}>
                <Text style={styles.entryName}>{entry.displayName}</Text>
                <View style={styles.levelPill}>
                  <Ionicons name="ribbon" size={10} color={Colors.accent.secondary} style={{ marginRight: 2 }} />
                  <Text style={styles.levelText}>Lv.{entry.level}</Text>
                </View>
              </View>
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Ionicons name="star" size={10} color={Colors.text.muted} />
                  <Text style={styles.entryStat}>{entry.totalScore}</Text>
                </View>
                <View style={styles.statItem}>
                  <Ionicons name="shield" size={10} color={Colors.text.muted} />
                  <Text style={styles.entryStat}>{entry.avgScore}</Text>
                </View>
                <View style={styles.statItem}>
                  <Ionicons name="chatbubbles" size={10} color={Colors.text.muted} />
                  <Text style={styles.entryStat}>{entry.debatesCompleted}</Text>
                </View>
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

  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },

  // Tabs
  tabRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: Colors.surface.default,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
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
    marginTop: Spacing.sm,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
    backgroundColor: Colors.surface.default,
    borderWidth: 1,
    borderColor: Colors.accent.primary,
  },
  retryText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.accent.primary,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginTop: Spacing.md,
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
  rankIconWrap: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  rankText: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.muted,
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
  levelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.elevated,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  levelText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.accent.secondary,
    fontWeight: Typography.fontWeight.bold as '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  entryStat: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
  },
});
