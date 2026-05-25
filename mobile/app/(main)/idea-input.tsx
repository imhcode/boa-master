// ============================================================
// BY ONE AYO -- Idea Input Screen
// First step of debate flow — user enters their idea/topic
// before choosing opponents
// ============================================================

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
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

type Suggestion = { label: string; icon: keyof typeof Ionicons.glyphMap };

const MAX_IDEA_LENGTH = 500;

// --- Suggestion Chips ---

const SUGGESTIONS: Suggestion[] = [
  { label: 'App idea', icon: 'bulb-outline' },
  { label: 'Business plan', icon: 'briefcase-outline' },
  { label: 'Research topic', icon: 'flask-outline' },
  { label: 'Creative project', icon: 'color-palette-outline' },
  { label: 'Social issue', icon: 'globe-outline' },
];

export default function IdeaInputScreen() {
  const params = useLocalSearchParams<{ idea?: string; mode?: string }>();
  const insets = useSafeAreaInsets();
  const [idea, setIdea] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  // Pre-fill idea when navigating from persona-select "Edit" button
  useEffect(() => {
    if (params.idea && !idea) {
      setIdea(params.idea);
    }
  }, [params.idea]);

  const charCount = idea.length;
  const isValid = idea.trim().length > 0;

  function handleContinue() {
    if (!isValid) return;
    const modeParam = params.mode ? `&mode=${params.mode}` : '';
    router.push({
      pathname: '/(main)/persona-select' as const,
      params: { idea: idea.trim(), mode: params.mode ?? '1v1' },
    });
  }

  function handleSuggestionTap(label: string) {
    // Suggestion chips are visual hints — user still types freely
    // In future: could pre-fill with template text
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.secondary} />
        </Pressable>
      </View>

      {/* Content */}
      <View style={styles.content}>
        {/* Hero */}
        <View style={styles.hero}>
          <Ionicons name="bulb-outline" size={48} color={Colors.text.primary} style={styles.heroEmoji} />
          <Text style={styles.heroTitle}>What's your idea?</Text>
          <Text style={styles.heroSubtitle}>
            Present your idea and we'll find the right opponents to challenge
            it
          </Text>
        </View>

        {/* Input */}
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
              if (text.length <= MAX_IDEA_LENGTH) {
                setIdea(text);
              }
            }}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder="e.g. I think remote work should be the default for all tech companies..."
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

        {/* Suggestion Chips */}
        <View style={styles.suggestionsRow}>
          {SUGGESTIONS.map((s) => (
            <Pressable
              key={s.label}
              style={styles.chip}
              onPress={() => handleSuggestionTap(s.label)}
            >
              <Ionicons name={s.icon} size={16} color={Colors.text.secondary} style={{marginRight: 4}} />
              <Text style={styles.chipText}>{s.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Footer */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.sm }]}>
        <Pressable
          style={[styles.button, !isValid && styles.buttonDisabled]}
          onPress={handleContinue}
          disabled={!isValid}
        >
          <Ionicons name="arrow-forward" size={20} color={Colors.text.primary} style={styles.buttonText} />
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

  // Header
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  backText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
  },

  // Content
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
  },

  // Hero
  hero: {
    alignItems: 'center',
    marginBottom: Spacing.xxl,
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
  heroSubtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: Typography.lineHeight.lg,
    paddingHorizontal: Spacing.md,
  },

  // Input
  inputContainer: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    minHeight: 160,
    backgroundColor: Colors.background.secondary,
    position: 'relative',
  },
  inputContainerFocused: {
    borderColor: Colors.accent.primary,
  },
  input: {
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
    flex: 1,
    paddingBottom: Spacing.lg,
  },
  charCount: {
    position: 'absolute',
    bottom: Spacing.sm,
    right: Spacing.sm,
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
  },
  charCountWarning: {
    color: Colors.accent.primary,
  },

  // Suggestion Chips
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    backgroundColor: Colors.surface.default,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
  },

  // Footer
  footer: {
    backgroundColor: Colors.background.primary,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  button: {
    backgroundColor: Colors.accent.primary,
    paddingVertical: Spacing.md,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
});
