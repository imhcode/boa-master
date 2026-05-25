// ============================================================
// BY ONE AYO — Brainstorm Result Screen
// Display synthesis output with revision capability
// ============================================================

import { useLocalSearchParams, Stack } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBrainstormStore } from '../../src/store/brainstormStore';
import type {
  BrainstormOutput,
  BrainstormOutputSection,
  BrainstormEnhancedOutput,
  BrainstormThematicCluster,
  BrainstormLegacyOutput,
} from '../../src/types/index';
import { apiClient } from '../../src/utils/api';
import { exportBrainstormPdf } from '../../src/utils/brainstorm-pdf';
import { Clipboard } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Colors from '../../src/theme/colors';

interface SynthesisPayload {
  output: BrainstormOutput;
}

interface RevisionPayload {
  section: string;
  content: string[];
}

// ─── Section Icons (Ionicons) ──────────────────────────────

const SECTION_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  coreIdea: 'bulb-outline',
  strengths: 'fitness-outline',
  weaknesses: 'alert-circle-outline',
  opportunities: 'rocket-outline',
  risks: 'search-outline',
  nextSteps: 'flag-outline',
};

const SECTION_LABELS: Record<string, string> = {
  coreIdea: 'Ide Utama',
  strengths: 'Kekuatan',
  weaknesses: 'Kelemahan',
  opportunities: 'Peluang',
  risks: 'Risiko',
  nextSteps: 'Langkah Selanjutnya',
};

// --- BMAD Enhanced Section Constants ---
const ENHANCED_SECTION_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  summary: 'document-text-outline',
  strengths: 'fitness-outline',
  weaknesses: 'alert-circle-outline',
  opportunities: 'rocket-outline',
  risks: 'search-outline',
  suggestions: 'bulb-outline',
  unansweredQuestions: 'help-circle-outline',
  nextSteps: 'flag-outline',
};

const ENHANCED_SECTION_LABELS: Record<string, string> = {
  summary: 'Ringkasan',
  strengths: 'Kekuatan',
  weaknesses: 'Kelemahan',
  opportunities: 'Peluang',
  risks: 'Risiko',
  suggestions: 'Saran',
  unansweredQuestions: 'Pertanyaan Terbuka',
  nextSteps: 'Langkah Selanjutnya',
};

export default function BrainstormResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { setOutput, updateOutputSection, currentSession } = useBrainstormStore();

  const [output, setLocalOutput] = useState<BrainstormOutput | null>(currentSession?.output ?? null);
  const [loading, setLoading] = useState(true);
  const loadingRef = useRef(true);
  const [error, setError] = useState('');
  const [expandedSection, setExpandedSection] = useState<string | null>('summary');
  const [revisingSection, setRevisingSection] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [revising, setRevising] = useState(false);

  // BMAD enhanced output detection
  const isEnhanced = output && 'thematicClusters' in output;
  const enhancedOutput = isEnhanced ? output as BrainstormEnhancedOutput : null;
  const isLegacy = output && 'coreIdea' in output;

  // Fetch brainstorm state
  useEffect(() => {
    let cancelled = false;

    async function fetchState() {
      try {
        const response = await apiClient.get<{ id: string; idea: string; focus?: string; language: string; phase?: string; output?: BrainstormOutput }>(`/brainstorm/${id}`);
        if (cancelled) return;

        const data = response.data;

        // If brainstorm still active (synthesizing), redirect to live screen
        if (data.phase && data.phase !== 'ended' && data.phase !== 'done' && !data.output) {
          // Stay in loading — poll until output is ready
          return;
        }

        if (data.output) {
          setOutput(data.output);
          setLocalOutput(data.output);
        }
        loadingRef.current = false;
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        loadingRef.current = false;
        setError(err instanceof Error ? err.message : 'Failed to load result');
        setLoading(false);
      }
    }

    fetchState();

    // Poll every 3s if still loading (brainstorm still synthesizing)
    const pollInterval = setInterval(() => {
      if (!cancelled && loadingRef.current) {
        fetchState();
      }
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(pollInterval);
    };
  }, [id, setOutput]);

  // Listen for revision updates via polling (simple approach)
  useEffect(() => {
    if (!revising) return;
    const interval = setInterval(async () => {
      try {
        const { data } = await apiClient.get<{ id: string; output?: BrainstormOutput }>(`/brainstorm/${id}`);
        if (data.output && JSON.stringify(data.output) !== JSON.stringify(output)) {
          setLocalOutput(data.output);
          setOutput(data.output);
        }
      } catch { /* ignore */ }
    }, 3000);
    return () => clearInterval(interval);
  }, [revising, id, output, setOutput]);

  const handleRevise = useCallback(async () => {
    if (!feedback.trim() || !revisingSection) return;
    setRevising(true);

    try {
      await apiClient.post(`/brainstorm/${id}/revise`, {
        section: revisingSection,
        feedback: feedback.trim(),
      });
      setFeedback('');
      setRevisingSection(null);
    } catch (err) {
      Alert.alert('Revision Failed', err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setRevising(false);
    }
  }, [feedback, revisingSection, id]);

  const handlePdf = useCallback(async () => {
    if (!output) return;
    try {
      await exportBrainstormPdf({
        idea: currentSession?.idea ?? '',
        output: output as unknown as Record<string, unknown>,
        focus: currentSession?.focus,
      });
    } catch (err) {
      Alert.alert('PDF Error', err instanceof Error ? err.message : 'Gagal export PDF');
    }
  }, [output, currentSession]);

  const handleShareLink = useCallback(async () => {
    if (!id) return;
    try {
      const { data } = await apiClient.post(`/share/brainstorm/${id}`);
      if (data.shareUrl) {
        Clipboard.setString(data.shareUrl);
        Alert.alert('Tautan Disalin', data.shareUrl);
      }
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Gagal membuat tautan');
    }
  }, [id]);

  const handleShare = useCallback(() => {
    if (!output) return;
    const text = Object.entries(output)
      .map(([key, items]) => `${SECTION_LABELS[key] ?? key}:\n${(items as string[]).join('\n')}`)
      .join('\n\n');
    Linking.openURL(`whatsapp://send?text=${encodeURIComponent(text)}`).catch(() => {
      // Fallback: copy to clipboard would need expo-clipboard
    });
  }, [output]);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <Stack.Screen options={{ title: 'Ringkasan Brainstorm' }} />
        <ActivityIndicator size="large" color="#6C5CE7" />
        <Text style={styles.loadingText}>Menyusun ringkasan...</Text>
      </SafeAreaView>
    );
  }

  if (error || !output) {
    return (
      <SafeAreaView style={styles.container}>
        <Stack.Screen options={{ title: 'Ringkasan Brainstorm' }} />
        <Text style={styles.errorText}>{error || 'Ringkuman belum tersedia'}</Text>
      </SafeAreaView>
    );
  }

    const sections = Object.entries(output) as Array<[keyof BrainstormOutput, string[]]>;

  // Compute header stats (works for both formats)
  const allItemCount = enhancedOutput
    ? enhancedOutput.totalIdeasGenerated ?? 0
    : sections.reduce((sum, [, items]) => sum + items.length, 0);
  const categoryCount = enhancedOutput
    ? enhancedOutput.thematicClusters.length + Object.keys(enhancedOutput).filter(k => !['thematicClusters','topIdeas','quickWins','breakthroughs','actionPlans','techniquesUsed','totalIdeasGenerated','domainDistribution'].includes(k)).length
    : sections.length;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Ringkasan Brainstorm' }} />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{currentSession?.idea ?? 'Brainstorm'}</Text>
        <Text style={styles.headerSub}>
          {allItemCount} points across {categoryCount} categories
        </Text>
        <View style={styles.headerActions}>
          <Pressable style={styles.shareBtn} onPress={handlePdf}>
            <Ionicons name="document-text-outline" size={14} color={Colors.text.muted} />
            <Text style={styles.shareBtnText}>PDF</Text>
          </Pressable>
          <Pressable style={styles.shareBtn} onPress={handleShareLink}>
            <Ionicons name="link-outline" size={14} color={Colors.text.muted} />
            <Text style={styles.shareBtnText}>Link</Text>
          </Pressable>
          <Pressable style={styles.shareBtn} onPress={handleShare}>
            <Ionicons name="share-outline" size={14} color={Colors.text.muted} />
            <Text style={styles.shareBtnText}>Share</Text>
          </Pressable>
        </View>
      </View>

      {/* --- Legacy output (pre-BMAD) --- */}
      {isLegacy && !isEnhanced && (() => {
        const legacySections = Object.entries(output as unknown as BrainstormLegacyOutput) as Array<[string, string[]]>;
        return (
          <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 + insets.bottom }]} showsVerticalScrollIndicator={false}>
            {legacySections.map(([key, items]) => {
              const isExpanded = expandedSection === key;
              const isThisRevising = revisingSection === key;
              return (
                <View key={key} style={styles.sectionCard}>
                  <Pressable style={styles.sectionHeader} onPress={() => setExpandedSection(isExpanded ? null : key)}>
                    <Ionicons name={SECTION_ICONS[key] ?? 'flag-outline'} size={18} color={Colors.accent.primary} style={styles.sectionIcon} />
                    <View style={styles.sectionTitleWrap}>
                      <Text style={styles.sectionTitle}>{SECTION_LABELS[key] ?? key}</Text>
                      <Text style={styles.sectionCount}>{items.length} item{items.length !== 1 ? 's' : ''}</Text>
                    </View>
                    <Text style={styles.expandArrow}>{isExpanded ? '▾' : '▸'}</Text>
                  </Pressable>
                  {isExpanded && (
                    <View style={styles.sectionBody}>
                      {items.map((item, i) => (
                        <View key={i} style={styles.itemRow}>
                          <Text style={styles.itemBullet}>•</Text>
                          <Text style={styles.itemText}>{item}</Text>
                        </View>
                      ))}
                      {!isThisRevising && (
                        <Pressable style={styles.reviseBtn} onPress={() => setRevisingSection(key)}>
                          <Ionicons name="create-outline" size={14} color={Colors.accent.primary} style={styles.reviseBtnText} />
                          <Text style={styles.reviseBtnText}>Request Revision</Text>
                        </Pressable>
                      )}
                      {isThisRevising && (
                        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                          <TextInput
                            style={styles.reviseInput}
                            placeholder={`How should "${SECTION_LABELS[key]}" be improved?`}
                            placeholderTextColor="#999"
                            value={feedback}
                            onChangeText={setFeedback}
                            multiline
                            autoFocus
                          />
                          <View style={styles.reviseActions}>
                            <Pressable
                              style={[styles.reviseSubmitBtn, !feedback.trim() && styles.reviseSubmitDisabled]}
                              onPress={handleRevise}
                              disabled={!feedback.trim() || revising}
                            >
                              <Ionicons name={revising ? 'hourglass-outline' : 'checkmark-circle-outline'} size={14} color={Colors.accent.primary} style={styles.reviseSubmitText} />
                              <Text style={styles.reviseSubmitText}>{revising ? 'Revising...' : 'Submit'}</Text>
                            </Pressable>
                            <Pressable style={styles.reviseCancelBtn} onPress={() => { setRevisingSection(null); setFeedback(''); }}>
                              <Text style={styles.reviseCancelText}>Cancel</Text>
                            </Pressable>
                          </View>
                        </KeyboardAvoidingView>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        );
      })()}

      {/* --- BMAD Enhanced Output --- */}
      {enhancedOutput && (() => {
        const baseSections = Object.entries(enhancedOutput).filter(
          ([key]) => !['thematicClusters', 'topIdeas', 'quickWins', 'breakthroughs', 'actionPlans', 'techniquesUsed', 'totalIdeasGenerated', 'domainDistribution'].includes(key)
        ) as Array<[keyof BrainstormOutput, string[]]>;

        return (
          <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 + insets.bottom }]} showsVerticalScrollIndicator={false}>
            {/* Stats bar */}
            <View style={styles.statsBar}>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{enhancedOutput.totalIdeasGenerated}</Text>
                <Text style={styles.statLabel}>Ideas</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{enhancedOutput.thematicClusters.length}</Text>
                <Text style={styles.statLabel}>Themes</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statValue}>{enhancedOutput.techniquesUsed.length}</Text>
                <Text style={styles.statLabel}>Techniques</Text>
              </View>
            </View>

            {/* Top Ideas */}
            {enhancedOutput.topIdeas.length > 0 && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="trophy-outline" size={20} color={Colors.accent.primary} style={styles.sectionIcon} />
                  <View style={styles.sectionTitleWrap}>
                    <Text style={styles.sectionTitle}>Top Ideas</Text>
                  </View>
                </View>
                <View style={styles.sectionBody}>
                  {enhancedOutput.topIdeas.map((idea, i) => (
                    <View key={i} style={styles.topIdeaRow}>
                      <Text style={styles.topIdeaRank}>#{i + 1}</Text>
                      <Text style={styles.topIdeaText}>{idea}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Breakthroughs */}
            {enhancedOutput.breakthroughs.length > 0 && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="flash-outline" size={20} color={Colors.accent.primary} style={styles.sectionIcon} />
                  <View style={styles.sectionTitleWrap}>
                    <Text style={styles.sectionTitle}>Breakthrough Concepts</Text>
                  </View>
                </View>
                <View style={styles.sectionBody}>
                  {enhancedOutput.breakthroughs.map((item, i) => (
                    <View key={i} style={styles.itemRow}>
                      <Ionicons name="sparkles-outline" size={12} color={Colors.accent.primary} style={styles.itemBullet} />
                      <Text style={styles.itemText}>{item}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Quick Wins */}
            {enhancedOutput.quickWins.length > 0 && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="bulb-outline" size={20} color={Colors.accent.primary} style={styles.sectionIcon} />
                  <View style={styles.sectionTitleWrap}>
                    <Text style={styles.sectionTitle}>Quick Wins</Text>
                  </View>
                </View>
                <View style={styles.sectionBody}>
                  {enhancedOutput.quickWins.map((item, i) => (
                    <View key={i} style={styles.itemRow}>
                      <Ionicons name="checkmark" size={12} color={Colors.accent.primary} style={styles.itemBullet} />
                      <Text style={styles.itemText}>{item}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Thematic Clusters */}
            {enhancedOutput.thematicClusters.map((cluster: BrainstormThematicCluster, ci: number) => (
              <View key={ci} style={styles.sectionCard}>
                <Pressable
                  style={styles.sectionHeader}
                  onPress={() => setExpandedSection(expandedSection === `cluster_${ci}` ? null : `cluster_${ci}`)}
                >
                  <Ionicons name="extension-puzzle-outline" size={20} color={Colors.accent.primary} style={styles.sectionIcon} />
                  <View style={styles.sectionTitleWrap}>
                    <Text style={styles.sectionTitle}>{cluster.theme}</Text>
                    <Text style={styles.sectionCount}>{cluster.ideas.length} ideas</Text>
                  </View>
                  <Text style={styles.expandArrow}>{expandedSection === `cluster_${ci}` ? '▾' : '▸'}</Text>
                </Pressable>
                {expandedSection === `cluster_${ci}` && (
                  <View style={styles.sectionBody}>
                    {cluster.ideas.map((idea, i) => (
                      <View key={i} style={styles.itemRow}>
                        <Text style={styles.itemBullet}>•</Text>
                        <Text style={styles.itemText}>{idea}</Text>
                      </View>
                    ))}
                    {cluster.connections.length > 0 && (
                      <View style={styles.connectionsWrap}>
                        <Ionicons name="link-outline" size={12} color={Colors.accent.primary} style={styles.connectionsLabel} />
                        <Text style={styles.connectionsLabel}>Connections:</Text>
                        {cluster.connections.map((c, i) => (
                          <Text key={i} style={styles.connectionText}>{c}</Text>
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </View>
            ))}

            {/* Action Plans */}
            {enhancedOutput.actionPlans.length > 0 && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="clipboard-outline" size={20} color={Colors.accent.primary} style={styles.sectionIcon} />
                  <View style={styles.sectionTitleWrap}>
                    <Text style={styles.sectionTitle}>Action Plans</Text>
                  </View>
                </View>
                <View style={styles.sectionBody}>
                  {enhancedOutput.actionPlans.map((plan, i) => (
                    <View key={i} style={styles.actionPlanCard}>
                      <View style={styles.actionPlanHeader}>
                        <Text style={styles.actionPlanIdea} numberOfLines={2}>{plan.idea}</Text>
                        <View style={[styles.priorityBadge, plan.priority === 'high' && styles.priorityHigh, plan.priority === 'medium' && styles.priorityMedium, plan.priority === 'low' && styles.priorityLow]}>
                          <Text style={styles.priorityText}>{plan.priority}</Text>
                        </View>
                      </View>
                      <Text style={styles.actionPlanTimeline}>⏱ {plan.timeline}</Text>
                      {plan.nextSteps.map((step, si) => (
                        <View key={si} style={styles.itemRow}>
                          <Text style={styles.itemBullet}>{si + 1}.</Text>
                          <Text style={styles.itemText}>{step}</Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Standard output sections (enhanced) */}
            {baseSections.map(([key, items]) => {
              const sectionKey = key as string;
              const isExpanded = expandedSection === sectionKey;
              const isThisRevising = revisingSection === sectionKey;
              const isTextSection = typeof items === 'string';

              if (isTextSection) {
                return (
                  <View key={sectionKey} style={styles.sectionCard}>
                    <Pressable style={styles.sectionHeader} onPress={() => setExpandedSection(isExpanded ? null : sectionKey)}>
                      <Ionicons name={ENHANCED_SECTION_ICONS[sectionKey] ?? 'flag-outline'} size={18} color={Colors.accent.primary} style={styles.sectionIcon} />
                      <View style={styles.sectionTitleWrap}>
                        <Text style={styles.sectionTitle}>{ENHANCED_SECTION_LABELS[sectionKey] ?? sectionKey}</Text>
                      </View>
                      <Text style={styles.expandArrow}>{isExpanded ? '▾' : '▸'}</Text>
                    </Pressable>
                    {isExpanded && (
                      <View style={styles.sectionBody}>
                        <Text style={styles.summaryText}>{items as unknown as string}</Text>
                      </View>
                    )}
                  </View>
                );
              }

              return (
                <View key={sectionKey} style={styles.sectionCard}>
                  <Pressable style={styles.sectionHeader} onPress={() => setExpandedSection(isExpanded ? null : sectionKey)}>
                    <Ionicons name={ENHANCED_SECTION_ICONS[sectionKey] ?? 'flag-outline'} size={18} color={Colors.accent.primary} style={styles.sectionIcon} />
                    <View style={styles.sectionTitleWrap}>
                      <Text style={styles.sectionTitle}>{ENHANCED_SECTION_LABELS[sectionKey] ?? sectionKey}</Text>
                      <Text style={styles.sectionCount}>{(items as string[]).length} item{(items as string[]).length !== 1 ? 's' : ''}</Text>
                    </View>
                    <Text style={styles.expandArrow}>{isExpanded ? '▾' : '▸'}</Text>
                  </Pressable>
                  {isExpanded && (
                    <View style={styles.sectionBody}>
                      {(items as string[]).map((item, i) => (
                        <View key={i} style={styles.itemRow}>
                          <Text style={styles.itemBullet}>•</Text>
                          <Text style={styles.itemText}>{item}</Text>
                        </View>
                      ))}
                      {!isThisRevising && (
                        <Pressable style={styles.reviseBtn} onPress={() => setRevisingSection(sectionKey)}>
                          <Ionicons name="create-outline" size={14} color={Colors.accent.primary} style={styles.reviseBtnText} />
                          <Text style={styles.reviseBtnText}>Request Revision</Text>
                        </Pressable>
                      )}
                      {isThisRevising && (
                        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                          <TextInput
                            style={styles.reviseInput}
                            placeholder={`How should "${ENHANCED_SECTION_LABELS[sectionKey]}" be improved?`}
                            placeholderTextColor="#999"
                            value={feedback}
                            onChangeText={setFeedback}
                            multiline
                            autoFocus
                          />
                          <View style={styles.reviseActions}>
                            <Pressable
                              style={[styles.reviseSubmitBtn, !feedback.trim() && styles.reviseSubmitDisabled]}
                              onPress={handleRevise}
                              disabled={!feedback.trim() || revising}
                            >
                              <Ionicons name={revising ? 'hourglass-outline' : 'checkmark-circle-outline'} size={14} color={Colors.accent.primary} style={styles.reviseSubmitText} />
                              <Text style={styles.reviseSubmitText}>{revising ? 'Revising...' : 'Submit'}</Text>
                            </Pressable>
                            <Pressable style={styles.reviseCancelBtn} onPress={() => { setRevisingSection(null); setFeedback(''); }}>
                              <Text style={styles.reviseCancelText}>Cancel</Text>
                            </Pressable>
                          </View>
                        </KeyboardAvoidingView>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        );
      })()}

      {/* Fallback: plain output (neither legacy nor enhanced) */}
      {!isLegacy && !isEnhanced && (
        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 + insets.bottom }]} showsVerticalScrollIndicator={false}>
          {sections.map(([key, items]) => {
            const sectionKey = key as string;
            const isExpanded = expandedSection === sectionKey;
            return (
              <View key={sectionKey} style={styles.sectionCard}>
                <Pressable style={styles.sectionHeader} onPress={() => setExpandedSection(isExpanded ? null : sectionKey)}>
                  <Ionicons name="flag-outline" size={20} color={Colors.accent.primary} style={styles.sectionIcon} />
                  <View style={styles.sectionTitleWrap}>
                    <Text style={styles.sectionTitle}>{sectionKey}</Text>
                    <Text style={styles.sectionCount}>{items.length} item{items.length !== 1 ? 's' : ''}</Text>
                  </View>
                  <Text style={styles.expandArrow}>{isExpanded ? '▾' : '▸'}</Text>
                </Pressable>
                {isExpanded && (
                  <View style={styles.sectionBody}>
                    {items.map((item, i) => (
                      <View key={i} style={styles.itemRow}>
                        <Text style={styles.itemBullet}>•</Text>
                        <Text style={styles.itemText}>{item}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F0F23',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1A1A3E',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: '#FFFFFF',
  },
  headerSub: {
    fontSize: 13,
    color: '#8888AA',
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    justifyContent: 'flex-end',
  },
  shareBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#6C5CE7',
  },
  shareBtnText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },
  sectionCard: {
    backgroundColor: '#16163A',
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  sectionIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  sectionTitleWrap: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: '#EEEEFF',
  },
  sectionCount: {
    fontSize: 12,
    color: '#7777AA',
    marginTop: 2,
  },
  expandArrow: {
    fontSize: 16,
    color: '#7777AA',
  },
  sectionBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: '#22224A',
  },
  itemRow: {
    flexDirection: 'row',
    marginTop: 10,
    paddingRight: 10,
  },
  itemBullet: {
    color: '#6C5CE7',
    fontSize: 14,
    marginRight: 8,
    marginTop: 2,
  },
  itemText: {
    flex: 1,
    fontSize: 14,
    color: '#CCCCDD',
    lineHeight: 20,
  },
  reviseBtn: {
    alignSelf: 'flex-start',
    marginTop: 14,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#6C5CE755',
  },
  reviseBtnText: {
    fontSize: 12,
    color: '#6C5CE7',
  },
  reviseInput: {
    marginTop: 10,
    backgroundColor: '#0F0F23',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#EEEEFF',
    minHeight: 80,
    textAlignVertical: 'top',
  },
  reviseActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  reviseSubmitBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#6C5CE7',
  },
  reviseSubmitDisabled: {
    opacity: 0.5,
  },
  reviseSubmitText: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: '#FFFFFF',
  },
  reviseCancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#22224A',
  },
  reviseCancelText: {
    fontSize: 13,
    color: '#8888AA',
  },
  errorText: {
    color: '#FF6B6B',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 40,
  },
  loadingText: {
    color: '#A0A0B8',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 16,
  },

  // Stats bar (BMAD)
  statsBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: '#16163A',
    borderRadius: 12,
    paddingVertical: 16,
    marginBottom: 12,
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700' as const,
    color: '#6C5CE7',
  },
  statLabel: {
    fontSize: 11,
    color: '#8888AA',
    marginTop: 2,
  },

  // Top ideas (BMAD)
  topIdeaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 10,
    paddingRight: 10,
  },
  topIdeaRank: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: '#FFD700',
    marginRight: 10,
    marginTop: 1,
  },
  topIdeaText: {
    flex: 1,
    fontSize: 14,
    color: '#EEEEFF',
    lineHeight: 20,
  },

  // Connections (BMAD)
  connectionsWrap: {
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#22224A',
  },
  connectionsLabel: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: '#A29BFE',
    marginBottom: 4,
  },
  connectionText: {
    fontSize: 13,
    color: '#9999BB',
    lineHeight: 18,
    marginBottom: 2,
  },

  // Summary text (BMAD)
  summaryText: {
    fontSize: 14,
    color: '#CCCCDD',
    lineHeight: 22,
  },

  // Action plans (BMAD)
  actionPlanCard: {
    backgroundColor: '#0F0F23',
    borderRadius: 8,
    padding: 12,
    marginTop: 10,
  },
  actionPlanHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  actionPlanIdea: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600' as const,
    color: '#EEEEFF',
    marginRight: 8,
  },
  actionPlanTimeline: {
    fontSize: 12,
    color: '#8888AA',
    marginBottom: 6,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  priorityHigh: { backgroundColor: '#FF6B6B30' },
  priorityMedium: { backgroundColor: '#FECA5730' },
  priorityLow: { backgroundColor: '#48DBFB30' },
  priorityText: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: '#EEEEFF',
  },
});
