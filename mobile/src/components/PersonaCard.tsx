// ============================================================
// BY ONE AYO — Persona Card Component
// Selectable card for persona grid with avatar, info, and badge
// ============================================================

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';
import type { PersonaConfig } from '../data/personas';
import DifficultyBadge from './DifficultyBadge';

type AgentRole = 'ally' | 'opponent';

type PersonaCardProps = {
  persona: PersonaConfig;
  selected: boolean;
  role?: AgentRole | null;
  disabled?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

function getInitials(name: string): string {
  return name
    .replace(/^The /, '')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function PersonaCard({
  persona,
  selected,
  role,
  disabled,
  onPress,
  onLongPress,
}: PersonaCardProps) {
  // Role-based colors: ally = green, opponent = red, none = purple
  const roleColor = role === 'ally'
    ? Colors.alignment.ally
    : role === 'opponent'
      ? Colors.alignment.opponent
      : Colors.accent.primary;

  const borderColor = selected ? roleColor : Colors.border;
  const bgColor = selected
    ? Colors.surface.elevated
    : Colors.surface.default;

  const roleConfig = role === 'ally'
    ? { label: 'ALLY', icon: 'hand-left-outline' as const }
    : role === 'opponent'
      ? { label: 'FOE', icon: 'flash-outline' as const }
      : null;

  return (
    <Pressable
      style={[styles.card, { borderColor, backgroundColor: bgColor }]}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${persona.name}, ${persona.difficulty}${role ? `, ${role}` : ''}`}
      accessibilityState={{ selected }}
    >
      {/* Avatar circle */}
      <View style={[styles.avatar, { backgroundColor: persona.color + '30' }]}>
        <Text style={[styles.avatarInitials, { color: persona.color }]}>
          {getInitials(persona.name)}
        </Text>
        <Text style={styles.avatarEmoji}>{persona.emoji}</Text>
      </View>

      {/* Info */}
      <Text style={styles.name} numberOfLines={1}>
        {persona.name}
      </Text>
      <Text style={styles.title} numberOfLines={1}>
        {persona.title}
      </Text>
      <Text style={styles.description} numberOfLines={2}>
        {persona.description}
      </Text>

      {/* Badge */}
      <DifficultyBadge
        difficulty={persona.difficulty}
        isPremium={persona.is_premium}
      />

      {/* Role badge — shown when selected with a role */}
      {selected && roleConfig && (
        <View style={[styles.roleBadge, { backgroundColor: roleColor }]}>
          <Ionicons name={roleConfig.icon} size={11} color={Colors.text.inverse} />
          <Text style={styles.roleBadgeText}>{roleConfig.label}</Text>
        </View>
      )}

      {/* Selected indicator — fallback check when no role */}
      {selected && !roleConfig && (
        <View style={styles.checkCircle}>
          <Ionicons name="checkmark" size={14} color={Colors.text.inverse} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 12,
    padding: Spacing.md,
    borderWidth: 1.5,
    position: 'relative',
    overflow: 'hidden',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
    position: 'relative',
  },
  avatarInitials: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
  },
  avatarEmoji: {
    position: 'absolute',
    bottom: -4,
    right: -6,
    fontSize: 16,
  },
  name: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  title: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    marginTop: 1,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  description: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
    marginTop: Spacing.sm,
    lineHeight: Typography.lineHeight.sm,
  },
  checkCircle: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleBadge: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  roleBadgeText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.inverse,
    letterSpacing: 0.5,
  },
});
