// ============================================================
// BY ONE AYO -- History Screen
// Past debate sessions with results and replay
// ============================================================

import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { useDebateStore } from '../../src/store/debateStore';
import type { DebateSession } from '../../src/types';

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

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getGrade(result: DebateSession['result']): string {
  if (!result) return '—';
  const total = result.logic + result.defense + result.consistency;
  if (total >= 90) return 'S';
  if (total >= 75) return 'A';
  if (total >= 60) return 'B';
  if (total >= 45) return 'C';
  if (total >= 30) return 'D';
  return 'F';
}

function getOutcome(debate: DebateSession): string {
  if (!debate.result) return 'ENDED';
  const hasNegative = debate.agents.some((a) => a.alignment < -50);
  const hasPositive = debate.agents.some((a) => a.alignment >= 50);
  if (hasPositive && !hasNegative) return 'WIN';
  if (hasNegative && !hasPositive) return 'LOSE';
  return 'STALEMATE';
}

function HistoryCard({ item }: { item: DebateSession }) {
  const grade = getGrade(item.result);
  const outcome = getOutcome(item);

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push(`/(main)/replay/${item.id}`)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.outcomeBadge}>
          <Text style={[styles.outcomeText, { color: outcomeColors[outcome] || '#6b7280' }]}>
            {outcome}
          </Text>
        </View>
        <View style={[styles.gradeBadge, { borderColor: gradeColors[grade] || '#6b7280' }]}>
          <Text style={[styles.gradeText, { color: gradeColors[grade] || '#6b7280' }]}>
            {grade}
          </Text>
        </View>
      </View>

      <Text style={styles.topic} numberOfLines={2}>{item.idea}</Text>

      <View style={styles.cardFooter}>
        <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
        <Text style={styles.xp}>+{item.result?.xp ?? 0} XP</Text>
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
    </Pressable>
  );
}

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

  const historyItems = debates.filter((d) => d.status === 'ended');

  return (
    <View style={styles.container}>
      <Text style={styles.title}>History</Text>
      <Text style={styles.subtitle}>{historyItems.length} debates completed</Text>

      <FlatList
        data={historyItems}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <HistoryCard item={item} />}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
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
    marginBottom: Spacing.lg,
  },
  list: {
    paddingBottom: Spacing.xxl,
  },
  separator: {
    height: Spacing.sm,
  },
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
});
