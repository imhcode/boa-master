// ============================================================
// BY ONE AYO — Brainstorm Setup Screen (BMAD)
// Choose approach + techniques, then start brainstorm
// ============================================================

import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { apiClient } from '../../src/utils/api';
import { useUIStore } from '../../src/store/uiStore';

// --- Types ---

type BrainstormApproach = 'ai-recommended' | 'user-selected' | 'random' | 'progressive';
type TechniqueCategory = 'collaborative' | 'creative' | 'deep' | 'structured' | 'theatrical' | 'wild' | 'introspective' | 'biomimetic' | 'quantum' | 'cultural';

interface BrainstormTechnique {
  id: string;
  name: string;
  category: TechniqueCategory;
  description: string;
  facilitationPrompts: string[];
  isDefault?: boolean;
}

// --- Constants ---

const MAX_IDEA_LENGTH = 500;
const MAX_TECHNIQUE_SELECTIONS = 5;

const APPROACHES: Array<{
  key: BrainstormApproach;
  icon: keyof typeof Ionicons.glyphMap;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
}> = [
  {
    key: 'ai-recommended',
    icon: 'sparkles-outline',
    labelId: 'Rekomendasi AI',
    labelEn: 'AI Recommended',
    descId: 'AI pilih teknik terbaik berdasarkan topikmu',
    descEn: 'AI picks the best techniques based on your topic',
  },
  {
    key: 'user-selected',
    icon: 'checkmark-done-outline',
    labelId: 'Pilih Sendiri',
    labelEn: 'My Selection',
    descId: 'Pilih teknik yang kamu mau dari library',
    descEn: 'Browse and pick techniques from the library',
  },
  {
    key: 'random',
    icon: 'shuffle-outline',
    labelId: 'Acak',
    labelEn: 'Surprise Me',
    descId: 'Teknik acak dari kategori berbeda',
    descEn: 'Random techniques from different categories',
  },
  {
    key: 'progressive',
    icon: 'trail-sign-outline',
    labelId: 'Progresif',
    labelEn: 'Progressive',
    descId: 'Divergen → Pola → Konvergen → Aksi',
    descEn: 'Divergent → Pattern → Convergent → Action',
  },
];

const CATEGORY_COLORS: Record<TechniqueCategory, string> = {
  collaborative: '#4FC3F7',
  creative: '#FF7043',
  deep: '#AB47BC',
  structured: '#66BB6A',
  theatrical: '#FFA726',
  wild: '#EF5350',
  introspective: '#7E57C2',
  biomimetic: '#26A69A',
  quantum: '#42A5F5',
  cultural: '#8D6E63',
};

const CATEGORY_ICONS: Record<TechniqueCategory, keyof typeof Ionicons.glyphMap> = {
  collaborative: 'people-outline',
  creative: 'color-palette-outline',
  deep: 'telescope-outline',
  structured: 'grid-outline',
  theatrical: 'basket-outline',
  wild: 'flash-outline',
  introspective: 'eye-outline',
  biomimetic: 'leaf-outline',
  quantum: 'at-outline',
  cultural: 'globe-outline',
};

// --- Main Screen ---

export default function BrainstormSetupScreen() {
  const language = useUIStore((s) => s.language);
  const insets = useSafeAreaInsets();

  const [idea, setIdea] = useState('');
  const [focus, setFocus] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');

  // BMAD state
  const [approach, setApproach] = useState<BrainstormApproach>('ai-recommended');
  const [techniques, setTechniques] = useState<BrainstormTechnique[]>([]);
  const [categories, setCategories] = useState<TechniqueCategory[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loadingTechniques, setLoadingTechniques] = useState(false);

  const isId = language === 'id';
  const isValid = idea.trim().length > 0;
  const charCount = idea.length;
  const selectedCount = selectedIds.size;

  // Fetch techniques on mount
  useEffect(() => {
    const fetchTechniques = async () => {
      setLoadingTechniques(true);
      try {
        const { data } = await apiClient.get<{
          techniques: BrainstormTechnique[];
          categories: TechniqueCategory[];
        }>('/brainstorm/techniques');
        setTechniques(data.techniques);
        setCategories(data.categories);
      } catch {
        // Silently fail — user can still use non-BMAD mode
      } finally {
        setLoadingTechniques(false);
      }
    };
    fetchTechniques();
  }, []);

  const toggleTechnique = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < MAX_TECHNIQUE_SELECTIONS) {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleStart = useCallback(async () => {
    if (!isValid || starting) return;

    setStarting(true);
    setStartError('');

    try {
      const payload: Record<string, unknown> = {
        idea: idea.trim(),
        focus: focus.trim() || undefined,
        language: language ?? 'en',
        approach,
      };

      if (approach === 'user-selected' && selectedIds.size > 0) {
        payload.selectedTechniques = Array.from(selectedIds);
      }

      const { data } = await apiClient.post<{
        id: string;
        idea: string;
        agents: Array<{ id: string; name: string; role: string }>;
        phase: string;
        approach?: string;
        selectedTechniques: BrainstormTechnique[];
        currentTechniqueIndex: number;
      }>('/brainstorm/start', payload);

      router.push(`/(main)/brainstorm/${data.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start brainstorm';
      setStartError(message);
    } finally {
      setStarting(false);
    }
  }, [isValid, starting, idea, focus, language, approach, selectedIds]);

  // Group techniques by category
  const techniquesByCategory = categories.map((cat) => ({
    category: cat,
    items: techniques.filter((t) => t.category === cat),
  })).filter((g) => g.items.length > 0);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor={Colors.background.primary} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="arrow-back" size={24} color={Colors.text.secondary} />
          </Pressable>
          <View style={styles.headerRow}>
            <Ionicons name="bulb" size={28} color={Colors.accent.secondary} />
            <Text style={styles.headerTitle}>
              {isId ? 'Brainstorm+' : 'Brainstorm+'}
            </Text>
          </View>
          <Text style={styles.headerSubtitle}>
            {isId
              ? 'Eksplorasi ide dengan teknik brainstorming profesional'
              : 'Explore ideas with professional brainstorming techniques'}
          </Text>
        </View>

        {/* Idea Input */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            <Ionicons name="create-outline" size={16} color={Colors.text.muted} />{' '}
            {isId ? 'Ide Kamu' : 'Your Idea'}
          </Text>
          <View style={[styles.inputContainer, isFocused && styles.inputContainerFocused]}>
            <TextInput
              style={styles.input}
              value={idea}
              onChangeText={(text) => {
                if (text.length <= MAX_IDEA_LENGTH) setIdea(text);
              }}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder={
                isId
                  ? 'Contoh: Aku mau bikin app yang bantu petani jual hasil panen langsung ke konsumen...'
                  : 'e.g. I want to build an app that helps farmers sell produce directly to consumers...'
              }
              placeholderTextColor={Colors.text.muted}
              multiline
              autoFocus
              maxLength={MAX_IDEA_LENGTH}
              textAlignVertical="top"
            />
            <Text style={[styles.charCount, charCount > MAX_IDEA_LENGTH * 0.9 && styles.charCountWarning]}>
              {charCount}/{MAX_IDEA_LENGTH}
            </Text>
          </View>

          {/* Focus Input */}
          <View style={styles.focusContainer}>
            <Ionicons name="locate-outline" size={16} color={Colors.text.muted} style={{ marginTop: 2 }} />
            <TextInput
              style={styles.focusInput}
              value={focus}
              onChangeText={setFocus}
              placeholder={
                isId
                  ? 'Fokus area (opsional) — misal: bisnis model, UX, teknis...'
                  : 'Focus area (optional) — e.g. business model, UX, technical...'
              }
              placeholderTextColor={Colors.text.muted}
              maxLength={200}
            />
          </View>
        </View>

        {/* Approach Picker */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            <Ionicons name="compass-outline" size={16} color={Colors.text.muted} />{' '}
            {isId ? 'Pendekatan' : 'Approach'}
          </Text>
          <View style={styles.approachGrid}>
            {APPROACHES.map((a) => {
              const isSelected = approach === a.key;
              return (
                <Pressable
                  key={a.key}
                  style={[styles.approachCard, isSelected && styles.approachCardSelected]}
                  onPress={() => setApproach(a.key)}
                >
                  <Ionicons
                    name={a.icon}
                    size={22}
                    color={isSelected ? Colors.accent.secondary : Colors.text.muted}
                  />
                  <Text style={[styles.approachLabel, isSelected && styles.approachLabelSelected]}>
                    {isId ? a.labelId : a.labelEn}
                  </Text>
                  <Text style={styles.approachDesc}>
                    {isId ? a.descId : a.descEn}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Technique Browser (only for user-selected) */}
        {approach === 'user-selected' && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                <Ionicons name="library-outline" size={16} color={Colors.text.muted} />{' '}
                {isId ? 'Pilih Teknik' : 'Select Techniques'}
              </Text>
              <View style={styles.selectionBadge}>
                <Text style={styles.selectionBadgeText}>
                  {selectedCount}/{MAX_TECHNIQUE_SELECTIONS}
                </Text>
              </View>
            </View>

            {loadingTechniques ? (
              <ActivityIndicator color={Colors.accent.secondary} style={{ marginVertical: 20 }} />
            ) : (
              techniquesByCategory.map((group) => (
                <View key={group.category} style={styles.categoryGroup}>
                  <View style={styles.categoryHeader}>
                    <Ionicons
                      name={CATEGORY_ICONS[group.category]}
                      size={14}
                      color={CATEGORY_COLORS[group.category]}
                    />
                    <Text style={[styles.categoryLabel, { color: CATEGORY_COLORS[group.category] }]}>
                      {group.category.charAt(0).toUpperCase() + group.category.slice(1).replace('_', ' ')}
                    </Text>
                  </View>
                  {group.items.map((tech) => {
                    const isSelected = selectedIds.has(tech.id);
                    const isDisabled = !isSelected && selectedCount >= MAX_TECHNIQUE_SELECTIONS;
                    return (
                      <Pressable
                        key={tech.id}
                        style={[
                          styles.techniqueItem,
                          isSelected && styles.techniqueItemSelected,
                          isDisabled && styles.techniqueItemDisabled,
                        ]}
                        onPress={() => !isDisabled && toggleTechnique(tech.id)}
                      >
                        <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
                          {isSelected && <Ionicons name="checkmark" size={14} color="#fff" />}
                        </View>
                        <View style={styles.techniqueInfo}>
                          <Text style={[styles.techniqueName, isSelected && styles.techniqueNameSelected]}>
                            {tech.name}
                          </Text>
                          <Text style={styles.techniqueDesc} numberOfLines={2}>
                            {tech.description}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))
            )}
          </View>
        )}

        {/* Active Technique Preview (non-user-selected) */}
        {approach !== 'user-selected' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              <Ionicons name="information-circle-outline" size={16} color={Colors.text.muted} />{' '}
              {isId ? 'Teknik akan dipilih' : 'Techniques will be selected'}
            </Text>
            <Text style={styles.hintText}>
              {approach === 'ai-recommended'
                ? isId
                  ? 'AI akan menganalisis topikmu dan memilih teknik yang paling relevan.'
                  : 'AI will analyze your topic and pick the most relevant techniques.'
                : approach === 'random'
                ? isId
                  ? '3-4 teknik acak dari kategori berbeda akan dipilih untuk variasi maksimal.'
                  : '3-4 random techniques from different categories for maximum variety.'
                : isId
                  ? 'Teknik akan mengikuti alur: Divergen → Pola → Konvergen → Aksi.'
                  : 'Techniques follow the flow: Divergent → Pattern → Convergent → Action.'}
            </Text>
          </View>
        )}

        {/* Error */}
        {startError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color={Colors.error} />
            <Text style={styles.errorText}>{startError}</Text>
          </View>
        ) : null}

        <View style={[styles.bottomSpacer, { height: 80 + insets.bottom }]} />
      </ScrollView>

      {/* Fixed Bottom Button */}
      <View style={[styles.bottomBar, { bottom: insets.bottom, paddingBottom: insets.bottom + Spacing.sm }]}>
        <Pressable
          style={[styles.startButton, (!isValid || starting) && styles.startButtonDisabled]}
          onPress={handleStart}
          disabled={!isValid || starting}
        >
          {starting ? (
            <ActivityIndicator color={Colors.text.inverse} />
          ) : (
            <>
              <Ionicons name="play-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.startButtonText}>
                {isId ? 'Mulai Brainstorm' : 'Start Brainstorm'}
              </Text>
            </>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  header: {
    marginBottom: Spacing.xl,
  },
  backText: {
    color: Colors.text.muted,
    fontSize: 14,
    marginBottom: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  headerTitle: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    lineHeight: Typography.lineHeight.xl,
    color: Colors.text.primary,
  },
  headerSubtitle: {
    fontSize: 14,
    fontWeight: Typography.fontWeight.regular as '400',
    lineHeight: Typography.lineHeight.md,
    color: Colors.text.muted,
  },
  section: {
    marginBottom: Spacing.xl,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600' as const,
    lineHeight: Typography.lineHeight.md,
    color: Colors.text.primary,
    marginBottom: Spacing.md,
  },
  inputContainer: {
    backgroundColor: Colors.background.secondary,
    borderRadius: 12,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  inputContainerFocused: {
    borderColor: Colors.accent.secondary,
  },
  input: {
    fontSize: 15,
    fontWeight: Typography.fontWeight.regular as '400',
    lineHeight: Typography.lineHeight.md,
    color: Colors.text.primary,
    minHeight: 100,
  },
  charCount: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.regular as '400',
    lineHeight: Typography.lineHeight.sm,
    color: Colors.text.muted,
    textAlign: 'right',
    marginTop: Spacing.xs,
  },
  charCountWarning: {
    color: Colors.error,
  },
  focusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background.secondary,
    borderRadius: 10,
    paddingHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: Spacing.xs,
  },
  focusInput: {
    fontSize: 14,
    fontWeight: Typography.fontWeight.regular as '400',
    lineHeight: Typography.lineHeight.md,
    color: Colors.text.primary,
    flex: 1,
    paddingVertical: Spacing.sm,
  },
  // Approach
  approachGrid: {
    gap: Spacing.sm,
  },
  approachCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background.secondary,
    borderRadius: 12,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: Spacing.sm,
  },
  approachCardSelected: {
    borderColor: Colors.accent.secondary,
    backgroundColor: `${Colors.accent.secondary}15`,
  },
  approachLabel: {
    fontSize: 14,
    fontWeight: '600' as const,
    lineHeight: Typography.lineHeight.md,
    color: Colors.text.primary,
  },
  approachLabelSelected: {
    color: Colors.accent.secondary,
  },
  approachDesc: {
    fontSize: 12,
    fontWeight: Typography.fontWeight.regular as '400',
    lineHeight: Typography.lineHeight.sm,
    color: Colors.text.muted,
    flex: 1,
  },
  // Selection badge
  selectionBadge: {
    backgroundColor: Colors.accent.secondary,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  selectionBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  // Category group
  categoryGroup: {
    marginBottom: Spacing.md,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: Spacing.xs,
  },
  categoryLabel: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  // Technique item
  techniqueItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.background.secondary,
    borderRadius: 10,
    padding: Spacing.sm,
    marginBottom: 6,
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  techniqueItemSelected: {
    borderColor: Colors.accent.secondary,
    backgroundColor: `${Colors.accent.secondary}10`,
  },
  techniqueItemDisabled: {
    opacity: 0.4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.text.muted,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: Colors.accent.secondary,
    borderColor: Colors.accent.secondary,
  },
  techniqueInfo: {
    flex: 1,
  },
  techniqueName: {
    fontSize: 14,
    fontWeight: '600' as const,
    lineHeight: Typography.lineHeight.md,
    color: Colors.text.primary,
  },
  techniqueNameSelected: {
    color: Colors.accent.secondary,
  },
  techniqueDesc: {
    fontSize: 12,
    fontWeight: Typography.fontWeight.regular as '400',
    lineHeight: 16,
    color: Colors.text.muted,
    marginTop: 2,
  },
  hintText: {
    fontSize: 13,
    fontWeight: Typography.fontWeight.regular as '400',
    lineHeight: 18,
    color: Colors.text.muted,
  },
  // Error
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: `${Colors.error}15`,
    borderRadius: 10,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  errorText: {
    fontSize: 13,
    fontWeight: Typography.fontWeight.regular as '400',
    lineHeight: Typography.lineHeight.sm,
    color: Colors.error,
    flex: 1,
  },
  // Bottom
  bottomSpacer: {
    height: 80,
  },
  bottomBar: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.background.primary,
    borderTopWidth: 1,
    borderTopColor: `${Colors.text.muted}20`,
  },
  startButton: {
    backgroundColor: Colors.accent.secondary,
    borderRadius: 14,
    paddingVertical: Spacing.md,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  startButtonDisabled: {
    opacity: 0.5,
  },
  startButtonText: {
    fontSize: 16,
    fontWeight: '700' as const,
    lineHeight: Typography.lineHeight.md,
    color: Colors.text.primary,
  },
});
