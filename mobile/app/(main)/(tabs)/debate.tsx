// ============================================================
// BY ONE AYO -- Main Debate Screen
// Home tab with debate modes and quick stats
// ============================================================

import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useEffect, useState } from 'react';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import { useUserStore } from '../../../src/store/userStore';
import { useUIStore } from '../../../src/store/uiStore';
import apiClient from '../../../src/utils/api';
import { getOrCreateDeviceId } from '../../../src/utils/deviceId';

// ── Mode cards ─────────────────────────────────────────────────

interface DebateMode {
  key: string;
  emoji: string;
  title: string;
  subtitle: string;
  route: string;
  color: string;
  badge?: string;
}

const DEBATE_MODES: DebateMode[] = [
  {
    key: '1v1',
    emoji: '⚔️',
    title: '1v1 Debate',
    subtitle: 'Classic — you vs 1 AI opponent',
    route: '/(main)/idea-input',
    color: Colors.accent.primary,
  },
  {
    key: 'ally',
    emoji: '🤝',
    title: 'Ally Mode',
    subtitle: 'Pick 1 ally + fight 2-3 opponents',
    route: '/(main)/idea-input?mode=ally',
    color: Colors.success,
    badge: 'NEW',
  },
  {
    key: 'multi',
    emoji: '🔥',
    title: 'Free-for-All',
    subtitle: '2-4 agents, no allies — pure chaos',
    route: '/(main)/idea-input?mode=multi',
    color: Colors.warning,
  },
  {
    key: 'brainstorm',
    emoji: '🧠',
    title: 'Brainstorm',
    subtitle: 'Collaborate with AI to refine ideas',
    route: '/(main)/brainstorm-input',
    color: Colors.accent.secondary,
  },
];

export default function DebateScreen() {
  const { totalDebates, xp, winRate, level, isLoadingStats, fetchStats } = useUserStore();
  const language = useUIStore((s) => s.language);
  const insets = useSafeAreaInsets();
  const [quickMatching, setQuickMatching] = useState(false);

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

  const handleModePress = (mode: DebateMode) => {
    if (mode.key === 'brainstorm') {
      router.push(mode.route as any);
    } else {
      router.push(mode.route as any);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing.xxl }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>BY ONE AYO</Text>
        <Text style={styles.headerSubtitle}>
          {language === 'id' ? 'Mesin Debat AI' : 'AI Debate Engine'}
        </Text>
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

      {/* Quick Match — Hero CTA */}
      <Pressable
        style={styles.quickMatchButton}
        onPress={handleQuickMatch}
        disabled={quickMatching}
      >
        <Text style={styles.quickMatchEmoji}>{quickMatching ? '⏳' : '⚡'}</Text>
        <View style={styles.quickMatchTextGroup}>
          <Text style={styles.quickMatchTitle}>
            {quickMatching ? 'Matching...' : 'Quick Match'}
          </Text>
          <Text style={styles.quickMatchSub}>
            {language === 'id' ? 'Langsung masuk arena' : 'Jump straight into the arena'}
          </Text>
        </View>
      </Pressable>

      {/* Mode Selection */}
      <Text style={styles.sectionTitle}>
        {language === 'id' ? 'Pilih Mode' : 'Choose Mode'}
      </Text>

      <View style={styles.modeGrid}>
        {DEBATE_MODES.map((mode) => (
          <Pressable
            key={mode.key}
            style={[styles.modeCard, { borderLeftColor: mode.color, borderLeftWidth: 3 }]}
            onPress={() => handleModePress(mode)}
          >
            <View style={styles.modeHeader}>
              <Text style={styles.modeEmoji}>{mode.emoji}</Text>
              {mode.badge ? (
                <View style={styles.modeBadge}>
                  <Text style={styles.modeBadgeText}>{mode.badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.modeTitle}>{mode.title}</Text>
            <Text style={styles.modeSubtitle}>{mode.subtitle}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

// ── Styles ─────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.background.primary,
    paddingHorizontal: Spacing.lg,
  },
  scrollContent: {
    paddingTop: Spacing.xl,
  },

  // Header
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

  // Stats
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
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

  // Level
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

  // Quick Match CTA
  quickMatchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.elevated,
    borderRadius: 16,
    padding: Spacing.lg,
    marginBottom: Spacing.xl,
    borderWidth: 1,
    borderColor: Colors.accent.primary,
  },
  quickMatchEmoji: {
    fontSize: 32,
    marginRight: Spacing.md,
  },
  quickMatchTextGroup: {
    flex: 1,
  },
  quickMatchTitle: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },
  quickMatchSub: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
    marginTop: 2,
  },

  // Section
  sectionTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.md,
  },

  // Mode Grid
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  modeCard: {
    width: '47%',
    backgroundColor: Colors.surface.default,
    borderRadius: 14,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  modeEmoji: {
    fontSize: 28,
  },
  modeBadge: {
    backgroundColor: Colors.accent.tertiary,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  modeBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: 0.5,
  },
  modeTitle: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: 2,
  },
  modeSubtitle: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    lineHeight: Typography.lineHeight.md,
  },
});
