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
import { Ionicons } from '@expo/vector-icons';

import Stitch from '../../src/theme/stitch';
import Spacing from '../../src/theme/spacing';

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
          <Ionicons name="arrow-back" size={24} color={Stitch.text.onBackground} />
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
            placeholderTextColor={Stitch.text.outline}
            multiline
            autoFocus
          />
        </View>

        {/* Persona Preview */}
        <View style={styles.personaPreview}>
          <Text style={styles.personaLabel}>Your opponents:</Text>
          <View style={styles.personaRow}>
            <View style={styles.personaChip}>
              <Ionicons name="help-circle-outline" size={14} color={Stitch.text.onBackground} />
              <Text style={styles.personaChipText}>Skeptic</Text>
            </View>
            <View style={styles.personaChip}>
              <Ionicons name="briefcase-outline" size={14} color={Stitch.text.onBackground} />
              <Text style={styles.personaChipText}>CEO</Text>
            </View>
          </View>
        </View>

        {/* Tutorial Hint */}
        <View style={styles.hintBox}>
          <Ionicons name="bulb-outline" size={20} color={Stitch.tertiary.default} />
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
          <Text style={styles.buttonText}>Start Debate</Text>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Stitch.bg.base,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: Stitch.text.onBackground,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontSize: 16,
    color: Stitch.text.outline,
    marginBottom: Spacing.xl,
  },
  inputContainer: {
    borderWidth: 1,
    borderColor: Stitch.glass.border,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.xl,
    minHeight: 100,
    backgroundColor: Stitch.bg.low,
  },
  inputFocused: {
    borderColor: Stitch.primary.container,
  },
  input: {
    fontSize: 16,
    color: Stitch.text.onBackground,
    flex: 1,
    textAlignVertical: 'top',
  },
  personaPreview: {
    marginBottom: Spacing.lg,
  },
  personaLabel: {
    fontSize: 12,
    color: Stitch.text.outline,
    marginBottom: Spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  personaRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  personaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Stitch.bg.high,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Stitch.glass.border,
    gap: 6,
  },
  personaChipText: {
    fontSize: 14,
    color: Stitch.text.onBackground,
  },
  hintBox: {
    backgroundColor: Stitch.bg.high,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.xl,
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: Stitch.glass.border,
  },
  hintText: {
    fontSize: 14,
    color: Stitch.text.outline,
    flex: 1,
    lineHeight: 20,
  },
  button: {
    backgroundColor: Stitch.primary.container,
    paddingVertical: Spacing.md,
    borderRadius: 12,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
});
