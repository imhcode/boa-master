// ============================================================
// BY ONE AYO — Difficulty Badge Component
// Visual indicator for persona difficulty level
// ============================================================

import { View, Text, StyleSheet } from 'react-native';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';
import type { PersonaConfig } from '../data/personas';

type DifficultyBadgeProps = {
  difficulty: PersonaConfig['difficulty'];
  isPremium: boolean;
};

const DIFFICULTY_CONFIG: Record<
  PersonaConfig['difficulty'],
  { label: string; bg: string; text: string }
> = {
  easy: { label: 'Easy', bg: 'rgba(0, 184, 148, 0.15)', text: '#00b894' },
  medium: { label: 'Medium', bg: 'rgba(253, 203, 110, 0.15)', text: '#fdcb6e' },
  hard: { label: 'Hard', bg: 'rgba(225, 112, 85, 0.15)', text: '#e17055' },
  extreme: { label: 'Premium', bg: 'rgba(108, 92, 231, 0.15)', text: '#6c5ce7' },
};

export default function DifficultyBadge({
  difficulty,
  isPremium,
}: DifficultyBadgeProps) {
  const config = DIFFICULTY_CONFIG[difficulty];
  const label = isPremium ? `🔒 ${config.label}` : config.label;

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: config.bg },
      ]}
    >
      <Text style={[styles.label, { color: config.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
  },
  label: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semibold as '600',
    letterSpacing: 0.3,
  },
});
