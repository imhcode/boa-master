// ============================================================
// BY ONE AYO -- Persona Select Screen
// Grid of persona cards for selecting debate opponents
// ============================================================

import { router } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { getPersonaEmoji } from '../../src/utils/helpers';

// --- Persona Data (MVP subset) ---

interface PersonaOption {
  name: string;
  category: string;
  description: string;
  aggressiveness: number;
  style: string;
}

const PERSONAS: PersonaOption[] = [
  { name: 'CEO', category: 'Business', description: 'Strategic, results-oriented, challenges viability', aggressiveness: 0.8, style: 'strategic' },
  { name: 'Investor', category: 'Business', description: 'Focuses on ROI, scalability, market fit', aggressiveness: 0.7, style: 'analytical' },
  { name: 'Product Manager', category: 'Business', description: 'Questions user value, prioritization, execution', aggressiveness: 0.5, style: 'analytical' },
  { name: 'Marketer', category: 'Business', description: 'Evaluates branding, audience, messaging', aggressiveness: 0.4, style: 'emotional' },
  { name: 'Developer', category: 'Tech', description: 'Technical feasibility, architecture, trade-offs', aggressiveness: 0.5, style: 'analytical' },
  { name: 'AI Researcher', category: 'Tech', description: 'Questions innovation, ethics, AI implications', aggressiveness: 0.6, style: 'analytical' },
  { name: 'Hacker', category: 'Tech', description: 'Stress-tests assumptions, finds edge cases', aggressiveness: 0.9, style: 'aggressive' },
  { name: 'Skeptic', category: 'Personality', description: 'Questions everything, demands evidence', aggressiveness: 0.7, style: 'analytical' },
  { name: 'Optimist', category: 'Personality', description: 'Sees potential, but pushes for concrete plans', aggressiveness: 0.3, style: 'calm' },
  { name: 'Realist', category: 'Personality', description: 'Practical, grounded, focuses on execution', aggressiveness: 0.5, style: 'calm' },
  { name: 'Cynic', category: 'Personality', description: 'Assumes worst case, challenges naivety', aggressiveness: 0.9, style: 'aggressive' },
  { name: 'Future You', category: 'Fun', description: 'Looking back — was this worth it?', aggressiveness: 0.6, style: 'emotional' },
  { name: 'Harsh Critic', category: 'Fun', description: 'Brutally honest, no sugarcoating', aggressiveness: 0.95, style: 'aggressive' },
  { name: 'Supportive Friend', category: 'Fun', description: 'Encouraging but still challenges weaknesses', aggressiveness: 0.2, style: 'calm' },
];

// --- Components ---

function PersonaCard({
  persona,
  selected,
  onPress,
}: {
  persona: PersonaOption;
  selected: boolean;
  onPress: () => void;
}) {
  const borderColor = selected ? Colors.accent.primary : Colors.border;
  const bgColor = selected ? Colors.surface.elevated : Colors.surface.default;

  return (
    <Pressable
      style={[styles.card, { borderColor, backgroundColor: bgColor }]}
      onPress={onPress}
    >
      <Text style={styles.cardEmoji}>{getPersonaEmoji(persona.name)}</Text>
      <Text style={styles.cardName}>{persona.name}</Text>
      <Text style={styles.cardCategory}>{persona.category}</Text>
      <Text style={styles.cardDescription} numberOfLines={2}>
        {persona.description}
      </Text>
      <View style={styles.aggressionBar}>
        <View
          style={[
            styles.aggressionFill,
            { width: `${persona.aggressiveness * 100}%` },
          ]}
        />
      </View>
      <Text style={styles.aggressionLabel}>
        Aggression: {Math.round(persona.aggressiveness * 100)}%
      </Text>
    </Pressable>
  );
}

// --- Main Screen ---

export default function PersonaSelectScreen() {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function togglePersona(name: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else if (next.size < 4) {
        next.add(name);
      }
      return next;
    });
  }

  function handleStart() {
    if (selected.size === 0) return;
    // TODO: Navigate to debate session with selected personas
    router.back();
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Choose Opponents</Text>
        <Text style={styles.headerSubtitle}>
          Select 1-4 personas to debate with
        </Text>
      </View>

      {/* Selected count */}
      <View style={styles.selectionBar}>
        <Text style={styles.selectionText}>
          {selected.size} selected
        </Text>
        {selected.size > 0 && (
          <Pressable onPress={() => setSelected(new Set())}>
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        )}
      </View>

      {/* Persona Grid */}
      <FlatList
        data={PERSONAS}
        numColumns={2}
        keyExtractor={(item) => item.name}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.grid}
        renderItem={({ item }) => (
          <PersonaCard
            persona={item}
            selected={selected.has(item.name)}
            onPress={() => togglePersona(item.name)}
          />
        )}
        showsVerticalScrollIndicator={false}
      />

      {/* Start Button */}
      <View style={styles.footer}>
        <Pressable
          style={[styles.startButton, selected.size === 0 && styles.buttonDisabled]}
          onPress={handleStart}
          disabled={selected.size === 0}
        >
          <Text style={styles.startButtonText}>
            Start Debate ({selected.size})
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  backText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  headerTitle: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },
  headerSubtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    marginTop: Spacing.xs,
  },
  selectionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  selectionText: {
    fontSize: Typography.fontSize.md,
    color: Colors.accent.primary,
    fontWeight: Typography.fontWeight.semibold as '600',
  },
  clearText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
  },
  grid: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  row: {
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  card: {
    flex: 1,
    borderRadius: 12,
    padding: Spacing.md,
    borderWidth: 1.5,
  },
  cardEmoji: {
    fontSize: 28,
    marginBottom: Spacing.sm,
  },
  cardName: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  cardCategory: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cardDescription: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
    marginTop: Spacing.sm,
    lineHeight: Typography.lineHeight.sm,
  },
  aggressionBar: {
    height: 3,
    backgroundColor: Colors.background.tertiary,
    borderRadius: 2,
    marginTop: Spacing.sm,
    overflow: 'hidden',
  },
  aggressionFill: {
    height: '100%',
    backgroundColor: Colors.tension.heated,
    borderRadius: 2,
  },
  aggressionLabel: {
    fontSize: 9,
    color: Colors.text.muted,
    marginTop: 2,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.background.primary,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  startButton: {
    backgroundColor: Colors.accent.primary,
    paddingVertical: Spacing.md,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  startButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
});
