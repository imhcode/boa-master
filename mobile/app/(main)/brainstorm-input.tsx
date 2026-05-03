// ============================================================
// BY ONE AYO — Brainstorm Input Screen
// Combined screen: enter idea/topic + select agents + start
// ============================================================

import { router } from 'expo-router';
import { useCallback, useState } from 'react';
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

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { PERSONAS, type PersonaConfig } from '../../src/data/personas';
import PersonaCard from '../../src/components/PersonaCard';
import { apiClient } from '../../src/utils/api';
import { useUIStore } from '../../src/store/uiStore';

// --- Constants ---

const MAX_IDEA_LENGTH = 500;
const MAX_AGENTS = 4;

const SUGGESTIONS = [
  '💡 App idea',
  '💼 Business plan',
  '🔬 Research topic',
  '🎨 Creative project',
  '🌍 Social issue',
];

// --- Filter ---

type FilterTab = 'all' | 'builder' | 'challenger' | 'innovator' | 'facilitator';

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'builder', label: 'Builder' },
  { key: 'challenger', label: 'Challenger' },
  { key: 'innovator', label: 'Innovator' },
  { key: 'facilitator', label: 'Facilitator' },
];

function matchesFilter(persona: PersonaConfig, tab: FilterTab): boolean {
  if (tab === 'all') return true;
  // Use BRAINSTORM_PERSONA_ROLE_MAP heuristic: each persona has a brainstorm role
  const roleMap: Record<string, FilterTab> = {
    'ceo': 'facilitator', 'product-manager': 'builder', 'pm': 'builder',
    'marketer': 'builder', 'skeptic': 'challenger', 'investor': 'challenger',
    'cynic': 'challenger', 'realist': 'challenger', 'developer': 'innovator',
    'hacker': 'innovator', 'ai-researcher': 'innovator', 'optimist': 'builder',
    'guru': 'facilitator', 'aktivis': 'builder', 'presiden': 'facilitator',
    'petani': 'builder', 'future-you': 'innovator', 'harsh-critic': 'challenger',
    'supportive-friend': 'builder',
  };
  return roleMap[persona.key] === tab;
}

// --- Main Screen ---

export default function BrainstormInputScreen() {
  const language = useUIStore((s) => s.language);
  const insets = useSafeAreaInsets();
  const [idea, setIdea] = useState('');
  const [focus, setFocus] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [isFocused, setIsFocused] = useState(false);
  const [focusFocused, setFocusFocused] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const isValid = idea.trim().length > 0;
  const charCount = idea.length;
  const isAtLimit = selected.size >= MAX_AGENTS;

  const togglePersona = useCallback((key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else if (next.size < MAX_AGENTS) {
        next.add(key);
      }
      return next;
    });
  }, []);

  const handleStart = useCallback(async () => {
    if (!isValid || selected.size === 0 || starting) return;

    setStarting(true);
    setStartError('');

    try {
      const { data } = await apiClient.post<{
        id: string;
        idea: string;
        agents: Array<{ id: string; name: string; role: string }>;
        status: string;
      }>('/brainstorm/start', {
        idea: idea.trim(),
        agents: Array.from(selected),
        focus: focus.trim() || undefined,
        language: language ?? 'en',
      });

      router.push(`/(main)/brainstorm/${data.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start brainstorm';
      setStartError(message);
    } finally {
      setStarting(false);
    }
  }, [isValid, selected, starting, idea, focus, language]);

  const filteredPersonas = PERSONAS.filter((p) => {
    if (!matchesFilter(p, activeTab)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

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
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Brainstorm</Text>
          <Text style={styles.headerSubtitle}>
            Collaborate with AI to explore and refine your idea
          </Text>
        </View>

        {/* Idea Input */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>💬 Your Idea</Text>
          <View
            style={[
              styles.inputContainer,
              isFocused && styles.inputContainerFocused,
            ]}
          >
            <TextInput
              style={styles.input}
              value={idea}
              onChangeText={(text) => {
                if (text.length <= MAX_IDEA_LENGTH) setIdea(text);
              }}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="e.g. I want to build an app that helps farmers sell produce directly to consumers..."
              placeholderTextColor={Colors.text.muted}
              multiline
              autoFocus
              maxLength={MAX_IDEA_LENGTH}
              textAlignVertical="top"
            />
            <Text
              style={[
                styles.charCount,
                charCount > MAX_IDEA_LENGTH * 0.9 && styles.charCountWarning,
              ]}
            >
              {charCount}/{MAX_IDEA_LENGTH}
            </Text>
          </View>

          {/* Focus Input (optional) */}
          <View
            style={[
              styles.focusContainer,
              focusFocused && styles.inputContainerFocused,
            ]}
          >
            <TextInput
              style={styles.focusInput}
              value={focus}
              onChangeText={setFocus}
              onFocus={() => setFocusFocused(true)}
              onBlur={() => setFocusFocused(false)}
              placeholder="Focus area (optional) — e.g. business model, UX, technical..."
              placeholderTextColor={Colors.text.muted}
              maxLength={200}
            />
          </View>
        </View>

        {/* Suggestion Chips */}
        <View style={styles.suggestionsRow}>
          {SUGGESTIONS.map((s) => (
            <Pressable key={s} style={styles.chip}>
              <Text style={styles.chipText}>{s}</Text>
            </Pressable>
          ))}
        </View>

        {/* Agent Selection */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>👥 Collaborators</Text>
            <Text style={styles.sectionCount}>
              {selected.size}/{MAX_AGENTS} selected
            </Text>
          </View>

          {/* Filter tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsRow}
          >
            {FILTER_TABS.map((tab) => (
              <Pressable
                key={tab.key}
                style={[styles.tab, activeTab === tab.key && styles.tabActive]}
                onPress={() => setActiveTab(tab.key)}
              >
                <Text
                  style={[
                    styles.tabText,
                    activeTab === tab.key && styles.tabTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Search */}
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search personas..."
              placeholderTextColor={Colors.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>

          {/* Persona Grid */}
          <View style={styles.personaGrid}>
            {filteredPersonas.map((persona) => (
              <View key={persona.key} style={styles.personaCardWrapper}>
                <PersonaCard
                  persona={persona}
                  selected={selected.has(persona.key)}
                  disabled={!selected.has(persona.key) && isAtLimit}
                  onPress={() => togglePersona(persona.key)}
                />
              </View>
            ))}
          </View>
        </View>

        {/* Error */}
        {startError ? (
          <Text style={styles.errorText}>{startError}</Text>
        ) : null}

        {/* Bottom spacing for button */}
        <View style={[styles.bottomSpacer, { height: 80 + insets.bottom }]} />
      </ScrollView>

      {/* Fixed Bottom Button */}
      <View style={[styles.bottomBar, { bottom: insets.bottom, paddingBottom: insets.bottom + Spacing.sm }]}>
        <Pressable
          style={[styles.startButton, (!isValid || selected.size === 0 || starting) && styles.startButtonDisabled]}
          onPress={handleStart}
          disabled={!isValid || selected.size === 0 || starting}
        >
          {starting ? (
            <ActivityIndicator color={Colors.text.inverse} />
          ) : (
            <Text style={styles.startButtonText}>Start Brainstorm →</Text>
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
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xxl,
  },

  // Header
  header: {
    marginBottom: Spacing.xl,
  },
  backText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    marginBottom: Spacing.md,
  },
  headerTitle: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    letterSpacing: 1,
  },
  headerSubtitle: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
    lineHeight: Typography.lineHeight.lg,
  },

  // Section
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
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    marginBottom: Spacing.md,
  },
  sectionCount: {
    fontSize: Typography.fontSize.sm,
    color: Colors.accent.primary,
    fontWeight: Typography.fontWeight.semibold as '600',
  },

  // Input
  inputContainer: {
    borderWidth: 1,
    borderColor: Colors.text.muted,
    borderRadius: 12,
    padding: Spacing.md,
    backgroundColor: Colors.background.secondary,
  },
  inputContainerFocused: {
    borderColor: Colors.accent.primary,
    borderWidth: 2,
  },
  input: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    minHeight: 80,
    lineHeight: Typography.lineHeight.lg,
  },
  charCount: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    textAlign: 'right',
    marginTop: Spacing.xs,
  },
  charCountWarning: {
    color: Colors.accent.tertiary,
  },

  // Focus input
  focusContainer: {
    borderWidth: 1,
    borderColor: Colors.text.muted,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.background.secondary,
    marginTop: Spacing.sm,
  },
  focusInput: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
  },

  // Suggestions
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  chip: {
    backgroundColor: Colors.background.tertiary,
    borderRadius: 20,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  chipText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },

  // Filter tabs
  tabsRow: {
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  tab: {
    backgroundColor: Colors.background.tertiary,
    borderRadius: 20,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  tabActive: {
    backgroundColor: Colors.accent.primary,
  },
  tabText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  tabTextActive: {
    color: Colors.text.inverse,
    fontWeight: Typography.fontWeight.semibold as '600',
  },

  // Search
  searchContainer: {
    marginBottom: Spacing.md,
  },
  searchInput: {
    backgroundColor: Colors.background.secondary,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
  },

  // Persona Grid
  personaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  personaCardWrapper: {
    width: '48%',
  },

  // Error
  errorText: {
    color: Colors.accent.tertiary,
    fontSize: Typography.fontSize.sm,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },

  // Bottom
  bottomSpacer: {
    height: 80,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.background.primary,
    borderTopWidth: 1,
    borderTopColor: Colors.background.tertiary,
  },
  startButton: {
    backgroundColor: Colors.accent.primary,
    borderRadius: 12,
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
  startButtonDisabled: {
    opacity: 0.5,
  },
  startButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.inverse,
  },
});
