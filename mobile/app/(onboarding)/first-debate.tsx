// ============================================================
// BY ONE AYO -- First Debate (Guided)
// Placeholder screen for the guided first debate experience
// Step 2-5 of onboarding: guided input, default personas,
// highlighted UI elements, and first clash moment
// ============================================================

import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';

const DEFAULT_IDEA = 'Aku punya ide aplikasi baru...';

export default function FirstDebateScreen() {
  const [idea, setIdea] = useState(DEFAULT_IDEA);
  const [isFocused, setIsFocused] = useState(false);

  function handleStartDebate() {
    if (!idea.trim()) return;
    router.replace('/(main)/debate');
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
      </View>

      <View style={styles.content}>
        {/* Title */}
        <Text style={styles.title}>Your First Debate</Text>
        <Text style={styles.subtitle}>
          Enter your idea and let the AI challenge it
        </Text>

        {/* Idea Input */}
        <View style={[styles.inputContainer, isFocused && styles.inputFocused]}>
          <TextInput
            style={styles.input}
            value={idea}
            onChangeText={setIdea}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder="What's your idea?"
            placeholderTextColor={Colors.text.muted}
            multiline
            autoFocus
          />
        </View>

        {/* Persona Preview */}
        <View style={styles.personaPreview}>
          <Text style={styles.personaLabel}>Your opponents:</Text>
          <View style={styles.personaRow}>
            <View style={styles.personaChip}>
              <Text style={styles.personaChipText}>🤔 Skeptic</Text>
            </View>
            <View style={styles.personaChip}>
              <Text style={styles.personaChipText}>👔 CEO</Text>
            </View>
          </View>
        </View>

        {/* Tutorial Hint */}
        <View style={styles.hintBox}>
          <Text style={styles.hintEmoji}>💡</Text>
          <Text style={styles.hintText}>
            Watch the tension bar and alignment indicators — they show how the
            AI is reacting to your arguments
          </Text>
        </View>

        {/* Start Button */}
        <Pressable
          style={[styles.button, !idea.trim() && styles.buttonDisabled]}
          onPress={handleStartDebate}
          disabled={!idea.trim()}
        >
          <Text style={styles.buttonText}>Start Debate →</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  backText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  title: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontSize: Typography.fontSize.lg,
    color: Colors.text.secondary,
    marginBottom: Spacing.xl,
  },
  inputContainer: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.xl,
    minHeight: 100,
    backgroundColor: Colors.background.secondary,
  },
  inputFocused: {
    borderColor: Colors.accent.primary,
  },
  input: {
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
    flex: 1,
    textAlignVertical: 'top',
  },
  personaPreview: {
    marginBottom: Spacing.lg,
  },
  personaLabel: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
    marginBottom: Spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  personaRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  personaChip: {
    backgroundColor: Colors.surface.default,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  personaChipText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
  },
  hintBox: {
    backgroundColor: Colors.surface.elevated,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.xl,
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  hintEmoji: {
    fontSize: 20,
  },
  hintText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    flex: 1,
    lineHeight: Typography.lineHeight.md,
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
