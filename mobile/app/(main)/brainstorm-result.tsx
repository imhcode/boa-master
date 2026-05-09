// ============================================================
// BY ONE AYO — Brainstorm Result Screen
// Display synthesis output with revision capability
// ============================================================

import { useLocalSearchParams, Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
} from '../../src/types/index';
import { apiClient } from '../../src/utils/api';
import { exportBrainstormPdf } from '../../src/utils/brainstorm-pdf';
import { Clipboard } from 'react-native';

interface SynthesisPayload {
  output: BrainstormOutput;
}

interface RevisionPayload {
  section: string;
  content: string[];
}

const SECTION_ICONS: Record<string, string> = {
  coreIdea: '💡',
  strengths: '💪',
  weaknesses: '⚠️',
  opportunities: '🚀',
  risks: '🔍',
  nextSteps: '📌',
};

const SECTION_LABELS: Record<string, string> = {
  coreIdea: 'Core Idea',
  strengths: 'Strengths',
  weaknesses: 'Weaknesses',
  opportunities: 'Opportunities',
  risks: 'Risks',
  nextSteps: 'Next Steps',
};

export default function BrainstormResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { setOutput, updateOutputSection, currentSession } = useBrainstormStore();

  const [output, setLocalOutput] = useState<BrainstormOutput | null>(currentSession?.output ?? null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedSection, setExpandedSection] = useState<string | null>('coreIdea');
  const [revisingSection, setRevisingSection] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [revising, setRevising] = useState(false);

  // Fetch brainstorm state
  useEffect(() => {
    let cancelled = false;

    async function fetchState() {
      try {
        const { data } = await apiClient.get<{ id: string; idea: string; focus?: string; language: string; output?: BrainstormOutput }>(`/brainstorm/${id}`);
        if (cancelled) return;

        if (data.output) {
          setOutput(data.output);
          setLocalOutput(data.output);
        }
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load result');
        setLoading(false);
      }
    }

    fetchState();
    return () => { cancelled = true; };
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
        <Stack.Screen options={{ title: 'Brainstorm Result' }} />
        <ActivityIndicator size="large" color="#6C5CE7" />
      </SafeAreaView>
    );
  }

  if (error || !output) {
    return (
      <SafeAreaView style={styles.container}>
        <Stack.Screen options={{ title: 'Brainstorm Result' }} />
        <Text style={styles.errorText}>{error || 'No output available'}</Text>
      </SafeAreaView>
    );
  }

    const sections = Object.entries(output) as Array<[keyof BrainstormOutput, string[]]>;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: '📋 Brainstorm Result' }} />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{currentSession?.idea ?? 'Brainstorm'}</Text>
        <Text style={styles.headerSub}>
          {sections.reduce((sum, [, items]) => sum + items.length, 0)} points across {sections.length} categories
        </Text>
        <View style={styles.headerActions}>
          <Pressable style={styles.shareBtn} onPress={handlePdf}>
            <Text style={styles.shareBtnText}>📄 PDF</Text>
          </Pressable>
          <Pressable style={styles.shareBtn} onPress={handleShareLink}>
            <Text style={styles.shareBtnText}>🔗 Link</Text>
          </Pressable>
          <Pressable style={styles.shareBtn} onPress={handleShare}>
            <Text style={styles.shareBtnText}>📤 Share</Text>
          </Pressable>
        </View>
      </View>

      {/* Sections */}
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        {sections.map(([key, items]) => {
          const sectionKey = key as string;
          const isExpanded = expandedSection === sectionKey;
          const isThisRevising = revisingSection === sectionKey;

          return (
            <View key={sectionKey} style={styles.sectionCard}>
              <Pressable
                style={styles.sectionHeader}
                onPress={() => setExpandedSection(isExpanded ? null : sectionKey)}
              >
                <Text style={styles.sectionIcon}>{SECTION_ICONS[sectionKey] ?? '📌'}</Text>
                <View style={styles.sectionTitleWrap}>
                  <Text style={styles.sectionTitle}>{SECTION_LABELS[sectionKey] ?? sectionKey}</Text>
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

                  {/* Revision button */}
                  {!isThisRevising && (
                    <Pressable
                      style={styles.reviseBtn}
                      onPress={() => setRevisingSection(sectionKey)}
                    >
                      <Text style={styles.reviseBtnText}>✏️ Request Revision</Text>
                    </Pressable>
                  )}

                  {/* Revision input */}
                  {isThisRevising && (
                    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                      <TextInput
                        style={styles.reviseInput}
                        placeholder={`How should "${SECTION_LABELS[sectionKey]}" be improved?`}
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
                          <Text style={styles.reviseSubmitText}>
                            {revising ? '⏳ Revising...' : '✅ Submit'}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={styles.reviseCancelBtn}
                          onPress={() => { setRevisingSection(null); setFeedback(''); }}
                        >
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
});
