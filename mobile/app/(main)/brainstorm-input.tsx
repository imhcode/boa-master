// ============================================================
// BY ONE AYO — Brainstorm Input Screen
// Enter idea + focus, then jump straight into brainstorm arena
// Default agents: The Architect, The Skeptic, The Visionary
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
import { Ionicons } from '@expo/vector-icons';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { apiClient } from '../../src/utils/api';
import { useUIStore } from '../../src/store/uiStore';

// --- Constants ---

const MAX_IDEA_LENGTH = 500;

const SUGGESTIONS = [
  { label: 'App idea', icon: 'bulb-outline' as const },
  { label: 'Business plan', icon: 'briefcase-outline' as const },
  { label: 'Research topic', icon: 'flask-outline' as const },
  { label: 'Creative project', icon: 'color-palette-outline' as const },
  { label: 'Social issue', icon: 'globe-outline' as const },
];

const DEFAULT_AGENTS = [
  { key: 'the-architect', name: 'The Architect', role: 'Builder' },
  { key: 'the-skeptic', name: 'The Skeptic', role: 'Challenger' },
  { key: 'the-visionary', name: 'The Visionary', role: 'Innovator' },
];

// --- Main Screen ---

export default function BrainstormInputScreen() {
  const language = useUIStore((s) => s.language);
  const insets = useSafeAreaInsets();
  const [idea, setIdea] = useState('');
  const [focus, setFocus] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [focusFocused, setFocusFocused] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');

  const isValid = idea.trim().length > 0;
  const charCount = idea.length;

  const handleStart = useCallback(async () => {
    if (!isValid || starting) return;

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
        // No agents → server uses default trio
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
  }, [isValid, starting, idea, focus, language]);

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
            <Text style={styles.headerTitle}>Brainstorm</Text>
          </View>
          <Text style={styles.headerSubtitle}>
            {language === 'id'
              ? 'Kolaborasi dengan AI untuk eksplorasi dan refinasi ide'
              : 'Collaborate with AI to explore and refine your idea'}
          </Text>
        </View>

        {/* Idea Input */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            <Ionicons name="create-outline" size={16} color={Colors.text.muted} />{' '}
            {language === 'id' ? 'Ide Kamu' : 'Your Idea'}
          </Text>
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
              placeholder={
                language === 'id'
                  ? 'Contoh: Aku mau bikin app yang bantu petani jual hasil panen langsung ke konsumen...'
                  : 'e.g. I want to build an app that helps farmers sell produce directly to consumers...'
              }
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
            <Ionicons name="locate-outline" size={16} color={Colors.text.muted} style={{ marginTop: 2 }} />
            <TextInput
              style={styles.focusInput}
              value={focus}
              onChangeText={setFocus}
              onFocus={() => setFocusFocused(true)}
              onBlur={() => setFocusFocused(false)}
              placeholder={
                language === 'id'
                  ? 'Fokus area (opsional) — misal: bisnis model, UX, teknis...'
                  : 'Focus area (optional) — e.g. business model, UX, technical...'
              }
              placeholderTextColor={Colors.text.muted}
              maxLength={200}
            />
          </View>
        </View>

        {/* Suggestion Chips */}
        <View style={styles.suggestionsRow}>
          {SUGGESTIONS.map((s) => (
            <Pressable
              key={s.label}
              style={styles.chip}
              onPress={() => setIdea(s.label)}
            >
              <Ionicons name={s.icon} size={14} color={Colors.text.muted} style={{ marginRight: 4 }} />
              <Text style={styles.chipText}>{s.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Default Agents Preview */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            <Ionicons name="people" size={16} color={Colors.text.muted} />{' '}
            {language === 'id' ? 'Tim AI Kamu' : 'Your AI Team'}
          </Text>
          <View style={styles.agentsRow}>
            {DEFAULT_AGENTS.map((agent) => (
              <View key={agent.key} style={styles.agentChip}>
                <Ionicons
                  name={agent.role === 'Builder' ? 'construct-outline' : agent.role === 'Challenger' ? 'alert-circle-outline' : 'rocket-outline'}
                  size={14}
                  color={Colors.accent.primary}
                />
                <View style={styles.agentInfo}>
                  <Text style={styles.agentName}>{agent.name}</Text>
                  <Text style={styles.agentRole}>{agent.role}</Text>
                </View>
              </View>
            ))}
          </View>
          <Text style={styles.agentsNote}>
            {language === 'id'
              ? 'Tim otomatis — Architect membangun, Skeptic menantang, Visionary berinovasi'
              : 'Auto-assigned — Architect builds, Skeptic challenges, Visionary innovates'}
          </Text>
        </View>

        {/* Error */}
        {startError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color={Colors.error} />
            <Text style={styles.errorText}>{startError}</Text>
          </View>
        ) : null}

        {/* Bottom spacing for button */}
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
              <Ionicons name="bulb-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.startButtonText}>
                {language === 'id' ? 'Mulai Brainstorm' : 'Start Brainstorm'}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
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
    lineHeight: Typography.lineHeight.lg,
  },

  // Section
  section: {
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    marginBottom: Spacing.md,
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
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: Colors.text.muted,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.background.secondary,
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  focusInput: {
    flex: 1,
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

  // Default Agents
  agentsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  agentChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.surface.default,
    borderRadius: 10,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  agentInfo: {
    flex: 1,
  },
  agentName: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  agentRole: {
    fontSize: 10,
    color: Colors.text.muted,
  },
  agentsNote: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    fontStyle: 'italic',
  },

  // Error
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.error + '15',
    borderRadius: 8,
    padding: Spacing.sm,
    marginBottom: Spacing.md,
  },
  errorText: {
    flex: 1,
    color: Colors.error,
    fontSize: Typography.fontSize.sm,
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
    paddingTop: Spacing.md,
    backgroundColor: Colors.background.primary,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  startButton: {
    backgroundColor: Colors.accent.secondary,
    borderRadius: 12,
    paddingVertical: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  startButtonDisabled: {
    opacity: 0.4,
  },
  startButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.inverse,
  },
});
