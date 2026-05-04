// ============================================================
// BY ONE AYO -- Main Debate Screen
// Home tab with 'Start Debate' button and quick stats
// ============================================================

import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useEffect, useState } from 'react';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import { useUserStore } from '../../../src/store/userStore';
import apiClient from '../../../src/utils/api';
import { getOrCreateDeviceId } from '../../../src/utils/deviceId';

export default function DebateScreen() {
  const { totalDebates, xp, winRate, level, isLoadingStats, fetchStats } = useUserStore();
  const insets = useSafeAreaInsets();
  const [quickMatching, setQuickMatching] = useState(false);

  // Fetch stats from server on mount
  useEffect(() => {
    fetchStats();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleQuickMatch = useCallback(async () => {
    if (quickMatching) return;
    setQuickMatching(true);

    try {
      const deviceId = await getOrCreateDeviceId();
      const { data } = await apiClient.post<{
        id: string;
        userId?: string;
        matchedPersona?: { key: string; name: string; emoji: string };
      }>('/debate/quickmatch', {}, {
        headers: { 'x-device-id': deviceId },
        skipAuth: true,
        timeout: 15000,
      });

      const userIdParam = data.userId
        ? `?userId=${encodeURIComponent(data.userId)}`
        : '';
      router.push(`/(main)/debate/${data.id}${userIdParam}`);
    } catch {
      // Silently fail — user can retry
    } finally {
      setQuickMatching(false);
    }
  }, [quickMatching]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing.xxl }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>BY ONE AYO</Text>
        <Text style={styles.headerSubtitle}>AI Debate Engine</Text>
      </View>

      {/* Stats Row */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{isLoadingStats ? '...' : totalDebates}</Text>
          <Text style={styles.statLabel}>Debates</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{isLoadingStats ? '...' : xp}</Text>
          <Text style={styles.statLabel}>XP</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{isLoadingStats ? '...' : `${Math.round(winRate)}%`}</Text>
          <Text style={styles.statLabel}>Win Rate</Text>
        </View>
      </View>

      {/* Level Badge */}
      {!isLoadingStats && (
        <View style={styles.levelBadge}>
          <Text style={styles.levelBadgeText}>Lv. {level}</Text>
        </View>
      )}

      {/* Hero Section */}
      <View style={styles.hero}>
        <Text style={styles.heroEmoji}>⚔️</Text>
        <Text style={styles.heroTitle}>Ready to Debate?</Text>
        <Text style={styles.heroDescription}>
          Present your idea and face AI opponents who will challenge every
          aspect of your thinking.
        </Text>
      </View>

      {/* Start Button */}
      <Pressable
        style={styles.startButton}
        onPress={() => router.push('/(main)/idea-input')}
      >
        <Text style={styles.startButtonText}>Start Debate</Text>
      </Pressable>

      {/* Quick Actions */}
      <View style={styles.quickActions}>
        <Pressable style={styles.quickAction} onPress={handleQuickMatch}>
          <Text style={styles.quickActionEmoji}>{quickMatching ? '⏳' : '🎯'}</Text>
          <Text style={styles.quickActionText}>{quickMatching ? 'Matching...' : 'Quick Match'}</Text>
        </Pressable>
        <Pressable style={styles.quickAction}>
          <Text style={styles.quickActionEmoji}>👥</Text>
          <Text style={styles.quickActionText}>Multi-Agent</Text>
        </Pressable>
        <Pressable style={styles.quickAction}>
          <Text style={styles.quickActionEmoji}>🎯</Text>
          <Text style={styles.quickActionText}>Player vs Player</Text>
        </Pressable>
        <Pressable style={styles.quickAction} onPress={() => router.push('/(main)/brainstorm-input')}>
          <Text style={styles.quickActionEmoji}>👥</Text>
          <Text style={styles.quickActionText}>Brainstorming Idea</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.background.primary,
    paddingHorizontal: Spacing.lg,
  },
  scrollContent: {
    paddingTop: Spacing.xl,
  },
  header: {
    marginBottom: Spacing.xl,
  },
  headerTitle: {
    fontSize: Typography.fontSize.xxl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    letterSpacing: 2,
  },
  headerSubtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  levelBadge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.accent.primary,
    borderRadius: 20,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    marginBottom: Spacing.xl,
  },
  levelBadgeText: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface.default,
    borderRadius: 12,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statValue: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },
  statLabel: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  hero: {
    alignItems: 'center',
    marginBottom: Spacing.xxl,
    paddingVertical: Spacing.lg,
  },
  heroEmoji: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  heroTitle: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  heroDescription: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: Typography.lineHeight.lg,
    paddingHorizontal: Spacing.md,
  },
  startButton: {
    backgroundColor: Colors.accent.primary,
    paddingVertical: Spacing.lg,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  startButtonText: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.lg,
  },
  quickAction: {
    width: '46%',
    backgroundColor: Colors.surface.default,
    borderRadius: 12,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quickActionEmoji: {
    fontSize: 24,
    marginBottom: Spacing.sm,
  },
  quickActionText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
    textAlign: 'center',
  },
});
