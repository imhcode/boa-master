// ============================================================
// BY ONE AYO — Debate Result Screen
// Shows scores, grade, agent results, insights after debate ends
// Route: /(main)/result/[id]
// ============================================================

import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useCallback, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Clipboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import { useDebateStore } from '../../../src/store/debateStore';
import apiClient from '../../../src/utils/api';
import { exportDebatePdf } from '../../../src/utils/debate-pdf';
import type { AgentState, DebateSession } from '../../../src/types';

import OutcomeBanner from '../../../src/components/OutcomeBanner';
import GradeBadge from '../../../src/components/GradeBadge';
import ScoreBar from '../../../src/components/ScoreBar';

// --- Helpers ---

type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';
type DebateOutcome = 'WIN' | 'LOSE' | 'GIVE_UP' | 'STALEMATE';

function computeGrade(total: number): Grade {
  if (total >= 90) return 'S';
  if (total >= 75) return 'A';
  if (total >= 60) return 'B';
  if (total >= 45) return 'C';
  if (total >= 30) return 'D';
  return 'F';
}

function computeOutcome(debate: DebateSession): DebateOutcome {
  const { result } = debate;
  if (!result) return 'GIVE_UP';

  // Check if user walked out
  const lastTurn = debate.turns[debate.turns.length - 1];
  if (lastTurn?.type === 'walk_out') return 'GIVE_UP';

  // Check if all agents became allies
  const allAllies = debate.agents.every((a) => a.mode === 'ally');
  if (allAllies) return 'WIN';

  // Check if majority are opponents
  const opponents = debate.agents.filter((a) => a.mode === 'opponent').length;
  if (opponents > debate.agents.length / 2) return 'LOSE';

  const total = result.logic + result.defense + result.consistency;
  if (total >= 75) return 'WIN';
  if (total >= 50) return 'STALEMATE';
  return 'LOSE';
}

function computePressureHandling(turns: { type: string }[]): number {
  const total = turns.length;
  if (total === 0) return 0;
  const defensive = turns.filter(
    (t) => t.type === 'defend' || t.type === 'counter' || t.type === 'calm',
  ).length;
  return Math.round((defensive / total) * 100);
}

function getModeEmoji(mode: string): string {
  switch (mode) {
    case 'ally': return '\u{1F91D}';
    case 'opponent': return '\u2694\uFE0F';
    default: return '\u{1F937}';
  }
}

function getModeLabel(mode: string): string {
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

// --- Mock bonuses for development ---
const MOCK_BONUSES = [
  { icon: '\u{1F4AA}', label: 'Survivor', description: 'Survived a coalition attack', points: 25 },
  { icon: '\u{1F525}', label: 'Under Pressure', description: 'Handled 3+ clashes', points: 15 },
  { icon: '\u{1F91D}', label: 'Diplomat', description: 'Converted an agent to ally', points: 30 },
];

// --- Component ---

export default function ResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { debates } = useDebateStore();

  const [apiDebate, setApiDebate] = useState<DebateSession | null>(null);
  const [fetching, setFetching] = useState(false);

  // Store lookup (fast path)
  const storeDebate = debates.find((d) => d.id === id) ?? null;
  const debate = storeDebate ?? apiDebate;

  // API fallback when not in store
  useEffect(() => {
    if (storeDebate?.result) return;
    let cancelled = false;
    setFetching(true);
    apiClient.get(`/debate/${id}`).then((res) => {
      if (cancelled) return;
      const d = res.data as any;
      if (d?.score) {
        const mapped: DebateSession = {
          id: d.id,
          idea: d.idea ?? '',
          agents: (d.agents ?? []).map((a: any) => ({
            id: a.id,
            name: a.name,
            tension: a.tension ?? 0,
            alignment: a.alignment ?? 0,
            trust: a.trust_to_user ?? a.trust ?? 50,
            mode: a.mode ?? ((a.alignment ?? 0) > 40 ? 'ally' : (a.alignment ?? 0) < -40 ? 'opponent' : 'neutral'),
            state: 'neutral',
            cooldowns: { autoAttackUntil: 0 },
            config: { aggressiveness: 0.5, patience: 0.5, influencePower: 0.5, style: 'balanced' },
          })),
          turns: (d.turns ?? []).map((t: any) => ({
            id: t.id,
            role: t.role,
            message: t.message ?? t.content ?? '',
            type: t.type ?? 'normal',
            strength: t.strength ?? 'medium',
            clash: t.clash ?? false,
            timestamp: t.created_at ? new Date(t.created_at).getTime() : Date.now(),
          })),
          result: {
            logic: d.score?.logic ?? 0,
            defense: d.score?.defense ?? 0,
            consistency: d.score?.consistency ?? 0,
            xp: d.score?.xp ?? 0,
            insight: d.score?.insight ?? { strongestArgument: 'N/A', weakestArgument: 'N/A', emotionalSpike: 0 },
            highlights: d.score?.highlights ?? [],
          },
          status: d.status ?? 'finished',
          sessionState: {
            turn: d.turnCount ?? 0,
            activeAgent: null,
            phase: 'end' as const,
            autoAttackCount: 0,
            lastStandCooldownUntil: 0,
            userImmunityUntil: 0,
            allyResponseEnabled: false,
          },
          createdAt: d.created_at ? new Date(d.created_at).getTime() : Date.now(),
        };
        setApiDebate(mapped);
      }
    }).catch(() => {}).finally(() => { if (!cancelled) setFetching(false); });
    return () => { cancelled = true; };
  }, [id, storeDebate]);

  const [displayXp, setDisplayXp] = useState(0);
  const xpAnimDone = useRef(false);

  // Animate XP counting up
  useEffect(() => {
    if (!debate?.result || xpAnimDone.current) return;
    xpAnimDone.current = true;

    const target = debate.result.xp;
    const duration = 1200;
    const startTime = Date.now();

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayXp(Math.round(eased * target));

      if (progress < 1) {
        requestAnimationFrame(tick);
      }
    };

    requestAnimationFrame(tick);
  }, [debate]);

  const handleDebateAgain = useCallback(() => {
    router.replace('/(main)/persona-select');
  }, []);

  const handleBackHome = useCallback(() => {
    router.replace('/(main)/debate');
  }, []);

  const handleExportPdf = useCallback(async () => {
    if (!debate) return;
    try {
      const { result: res, agents: ags, turns: tns, idea } = debate;
      await exportDebatePdf({
        topic: idea,
        mode: 'classic',
        agents: ags.map((a) => ({
          name: a.name,
          role: a.mode,
          tension: a.tension,
          alignment: a.alignment,
        })),
        turnCount: tns.length,
        score: res
          ? {
              logic: res.logic,
              defense: res.defense,
              consistency: res.consistency,
              total: res.logic + res.defense + res.consistency,
              xp: res.xp,
              insights: res.insight as any,
            }
          : null,
        highlights: res?.highlights,
      });
    } catch (err) {
      Alert.alert('PDF Error', err instanceof Error ? err.message : 'Gagal export PDF');
    }
  }, [debate]);

  const handleShareLink = useCallback(async () => {
    if (!id) return;
    try {
      const { data } = await apiClient.post<{ shareUrl: string }>(`/share/debate/${id}`);
      if (data.shareUrl) {
        Clipboard.setString(data.shareUrl);
        Alert.alert('Tautan Disalin', data.shareUrl);
      }
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Gagal membuat tautan');
    }
  }, [id]);

  // --- Not found / Loading ---
  if (!debate?.result) {
    return (
      <View style={styles.container}>
      <View style={styles.emptyState}>
        <Ionicons name={fetching ? "hourglass-outline" : "search-outline"} size={48} color={Colors.text.muted} style={styles.emptyEmoji} />
        <Text style={styles.emptyTitle}>{fetching ? 'Loading...' : 'Result Not Found'}</Text>
        {!fetching && (
          <Text style={styles.emptyDescription}>
            This debate result could not be found.
          </Text>
        )}
        <Pressable style={styles.primaryButton} onPress={handleBackHome}>
          <Text style={styles.primaryButtonText}>Back to Home</Text>
        </Pressable>
      </View>
      </View>
    );
  }

  const { result, agents, turns } = debate;
  const outcome = computeOutcome(debate);
  const totalScore = result.logic + result.defense + result.consistency;
  const grade = computeGrade(totalScore);
  const pressureHandling = computePressureHandling(turns);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing.sm }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Section: Outcome + Grade */}
        <View style={styles.topSection}>
          <OutcomeBanner outcome={outcome} />
          <GradeBadge grade={grade} />
          <View style={styles.xpRow}>
            <Text style={styles.xpLabel}>XP Earned</Text>
            <Text style={styles.xpValue}>+{displayXp}</Text>
          </View>
        </View>

        {/* Section: Score Breakdown */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Score Breakdown</Text>
          <View style={styles.sectionCard}>
            <ScoreBar label="Logic" value={result.logic} max={40} />
            <ScoreBar label="Defense" value={result.defense} max={30} />
            <ScoreBar label="Consistency" value={result.consistency} max={30} />
            <ScoreBar label="Pressure Handling" value={pressureHandling} max={100} />
          </View>
        </View>

        {/* Section: Agent Results */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Agent Results</Text>
          <View style={styles.sectionCard}>
            {agents.map((agent: AgentState) => (
              <View key={agent.id} style={styles.agentRow}>
                <View style={styles.agentInfo}>
                  <Text style={styles.agentName}>{agent.name}</Text>
                  <View style={styles.agentTags}>
                    <Text style={styles.agentTag}>
                      {getModeEmoji(agent.mode)} {getModeLabel(agent.mode)}
                    </Text>
                    <Text style={styles.agentTagSmall}>
                      {agent.alignment > 0 ? '+' : ''}{agent.alignment} align
                    </Text>
                  </View>
                </View>
                <View style={styles.agentRight}>
                  {agent.mode === 'ally' && (
                    <View style={styles.convertedBadge}>
                      <Text style={styles.convertedText}>Converted</Text>
                    </View>
                  )}
                  <Text
                    style={[
                      styles.agentTension,
                      {
                        color:
                          agent.tension >= 70
                            ? Colors.tension.heated
                            : agent.tension >= 30
                              ? Colors.tension.engaged
                              : Colors.tension.calm,
                      },
                    ]}
                  >
                    {agent.tension}{'\u{1F525}'}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Section: Bonuses */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Bonuses</Text>
          <View style={styles.sectionCard}>
            {MOCK_BONUSES.map((bonus, i) => (
              <View key={i} style={styles.bonusRow}>
                <Text style={styles.bonusIcon}>{bonus.icon}</Text>
                <View style={styles.bonusInfo}>
                  <Text style={styles.bonusLabel}>{bonus.label}</Text>
                  <Text style={styles.bonusDescription}>{bonus.description}</Text>
                </View>
                <Text style={styles.bonusPoints}>+{bonus.points}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Section: Insights */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Insights</Text>
          <View style={styles.sectionCard}>
            <View style={styles.insightItem}>
              <Text style={styles.insightLabel}>&#x1F9E0; Strongest Argument</Text>
              <View style={styles.quoteBox}>
                <Text style={styles.quoteText}>
                  "{result.insight.strongestArgument}"
                </Text>
              </View>
            </View>
            <View style={styles.insightItem}>
              <Text style={styles.insightLabel}>&#x26A0;&#xFE0F; Weakest Argument</Text>
              <View style={styles.quoteBox}>
                <Text style={styles.quoteText}>
                  "{result.insight.weakestArgument}"
                </Text>
              </View>
            </View>
            <View style={styles.insightItem}>
              <Text style={styles.insightLabel}>&#x2764;&#xFE0F; Emotional Spike</Text>
              <Text style={styles.spikeValue}>
                HR peaked at {Math.round(70 + result.insight.emotionalSpike * 0.7)} bpm
              </Text>
            </View>
          </View>
        </View>

        {/* Section: Highlights */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Highlights</Text>
          <View style={styles.sectionCard}>
            {result.highlights.map((highlight, i) => (
              <View key={i} style={styles.highlightRow}>
                <View style={styles.highlightDot} />
                <Text style={styles.highlightText}>{highlight}</Text>
              </View>
            ))}
            {result.highlights.length === 0 && (
              <Text style={styles.noHighlights}>No highlights recorded</Text>
            )}
          </View>
        </View>

        {/* Bottom Actions */}
        <View style={styles.actions}>
          <Pressable style={styles.primaryButton} onPress={handleDebateAgain}>
            <Text style={styles.primaryButtonText}>Debate Again</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={handleExportPdf}>
            <Ionicons name="document-text-outline" size={16} color={Colors.text.muted} style={styles.secondaryButtonText} />
            <Text style={styles.secondaryButtonText}>Export PDF</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={handleShareLink}>
            <Ionicons name="link-outline" size={16} color={Colors.text.muted} style={styles.secondaryButtonText} />
            <Text style={styles.secondaryButtonText}>Bagikan Link</Text>
          </Pressable>
          <Pressable style={styles.textButton} onPress={handleBackHome}>
            <Text style={styles.textButtonText}>Back to Home</Text>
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
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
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

  // Top section
  topSection: {
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  xpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  xpLabel: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
  },
  xpValue: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.accent.primary,
  },

  // Sections
  section: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  sectionCard: {
    backgroundColor: Colors.background.card,
    borderRadius: 12,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  // Agent results
  agentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  agentInfo: {
    flex: 1,
  },
  agentName: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  agentTags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 2,
  },
  agentTag: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  agentTagSmall: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
  },
  agentRight: {
    alignItems: 'flex-end',
    gap: Spacing.xs,
  },
  convertedBadge: {
    backgroundColor: 'rgba(0, 184, 148, 0.15)',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
  },
  convertedText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.alignment.ally,
  },
  agentTension: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.medium as '500',
  },

  // Bonuses
  bonusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  bonusIcon: {
    fontSize: 20,
    marginRight: Spacing.sm,
  },
  bonusInfo: {
    flex: 1,
  },
  bonusLabel: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  bonusDescription: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    marginTop: 1,
  },
  bonusPoints: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.accent.primary,
  },

  // Insights
  insightItem: {
    marginBottom: Spacing.md,
  },
  insightLabel: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.secondary,
    marginBottom: Spacing.xs,
  },
  quoteBox: {
    backgroundColor: Colors.surface.default,
    borderRadius: 8,
    padding: Spacing.sm,
    borderLeftWidth: 3,
    borderLeftColor: Colors.accent.primary,
  },
  quoteText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
    fontStyle: 'italic',
    lineHeight: Typography.lineHeight.sm,
  },
  spikeValue: {
    fontSize: Typography.fontSize.sm,
    color: Colors.hr.high,
    fontWeight: Typography.fontWeight.medium as '500',
  },

  // Highlights
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    gap: Spacing.sm,
  },
  highlightDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.accent.secondary,
  },
  highlightText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
    flex: 1,
  },
  noHighlights: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
    textAlign: 'center',
    paddingVertical: Spacing.md,
  },

  // Buttons
  actions: {
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  primaryButton: {
    backgroundColor: Colors.accent.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  primaryButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  secondaryButton: {
    backgroundColor: Colors.surface.elevated,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  secondaryButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.secondary,
  },
  textButton: {
    paddingVertical: Spacing.sm,
  },
  textButtonText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
  },
});
