// ============================================================
// BY ONE AYO — Agent Card Component
// Compact horizontal card per agent with avatar ring, mode badge,
// and tension glow indicator. Replaces TensionBar + AlignmentIndicator.
// ============================================================

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';
import type { AgentMode } from '../types';

type AgentCardProps = {
  name: string;
  tension: number;       // 0-100
  alignment: number;     // -100 to +100
  mode: AgentMode;
  role?: 'ally' | 'opponent';  // initial assigned role (distinct from dynamic mode)
  isActive?: boolean;     // true if currently speaking
};

function getTensionColor(tension: number): string {
  if (tension >= 80) return Colors.tension.critical;
  if (tension >= 60) return Colors.tension.heated;
  if (tension >= 30) return Colors.tension.engaged;
  return Colors.tension.calm;
}

function getTensionLabel(tension: number): string {
  if (tension >= 80) return 'CRITICAL';
  if (tension >= 60) return 'HEATED';
  if (tension >= 30) return 'ENGAGED';
  return 'CALM';
}

function getModeConfig(mode: AgentMode): { label: string; color: string; bg: string } {
  switch (mode) {
    case 'ally':
      return { label: 'ALLY', color: Colors.alignment.ally, bg: 'rgba(0,184,148,0.15)' };
    case 'opponent':
      return { label: 'FOE', color: Colors.alignment.opponent, bg: 'rgba(214,48,49,0.15)' };
    default:
      return { label: 'NEU', color: Colors.alignment.neutral, bg: 'rgba(99,110,114,0.15)' };
  }
}

function getAlignmentIcon(alignment: number): { name: keyof typeof Ionicons.glyphMap; color: string } {
  if (alignment > 40) return { name: 'hand-left-outline', color: Colors.alignment.ally };
  if (alignment < -40) return { name: 'flash-outline', color: Colors.alignment.opponent };
  return { name: 'remove-outline', color: Colors.text.muted };
}

// Avatar initial from agent name
function getInitial(name: string): string {
  return name.charAt(0).toUpperCase();
}

export default function AgentCard({
  name,
  tension,
  alignment,
  mode,
  role,
  isActive = false,
}: AgentCardProps) {
  const glowAnim = useRef(new Animated.Value(isActive ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(glowAnim, {
      toValue: isActive ? 1 : 0,
      duration: 400,
      useNativeDriver: false,
    }).start();
  }, [isActive, glowAnim]);

  const tensionColor = getTensionColor(tension);
  const tensionLabel = getTensionLabel(tension);
  const modeConfig = getModeConfig(mode);

  const ringColor = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(108,92,231,0.2)', tensionColor],
  });

  const ringWidth = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 3],
  });

  return (
    <View style={[styles.card, isActive && styles.cardActive]}>
      {/* Avatar with tension ring */}
      <Animated.View
        style={[
          styles.avatarRing,
          {
            borderColor: ringColor,
            borderWidth: ringWidth,
          },
        ]}
      >
        <View style={[styles.avatar, { backgroundColor: tensionColor + '33' }]}>
          <Text style={[styles.avatarText, { color: tensionColor }]}>
            {getInitial(name)}
          </Text>
        </View>
      </Animated.View>

      {/* Info section */}
      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {(() => {
            const icon = getAlignmentIcon(alignment);
            return <Ionicons name={icon.name} size={14} color={icon.color} />;
          })()}
        </View>
        <View style={styles.badges}>
          {/* Role badge (initial assigned role) */}
          {role && (
            <View style={[styles.roleBadge, { backgroundColor: role === 'ally' ? 'rgba(0,184,148,0.2)' : 'rgba(214,48,49,0.2)' }]}>
              <Ionicons
                name={role === 'ally' ? 'hand-left-outline' : 'flash-outline'}
                size={12}
                color={role === 'ally' ? Colors.alignment.ally : Colors.alignment.opponent}
              />
            </View>
          )}
          {/* Mode badge */}
          <View style={[styles.modeBadge, { backgroundColor: modeConfig.bg }]}>
            <Text style={[styles.modeText, { color: modeConfig.color }]}>
              {modeConfig.label}
            </Text>
          </View>
          {/* Tension badge */}
          <View style={[styles.tensionBadge, { backgroundColor: tensionColor + '22' }]}>
            <View style={[styles.tensionDot, { backgroundColor: tensionColor }]} />
            <Text style={[styles.tensionText, { color: tensionColor }]}>
              {tensionLabel}
            </Text>
          </View>
        </View>
      </View>

      {/* Tension value */}
      <Text style={[styles.tensionValue, { color: tensionColor }]}>
        {Math.round(tension)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.default,
    borderRadius: 14,
    padding: Spacing.sm,
    gap: Spacing.sm,
    flex: 1,
    minHeight: 52,
  },
  cardActive: {
    backgroundColor: Colors.background.tertiary,
    shadowColor: Colors.accent.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  avatarRing: {
    borderRadius: 18,
    padding: 2,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.bold as '700',
  },
  info: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  name: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    flex: 1,
  },
  badges: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  modeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  roleBadge: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeText: {
    fontSize: 9,
    fontWeight: Typography.fontWeight.bold as '700',
    letterSpacing: 0.5,
  },
  tensionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  tensionDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  tensionText: {
    fontSize: 9,
    fontWeight: Typography.fontWeight.bold as '700',
    letterSpacing: 0.3,
  },
  tensionValue: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
    width: 30,
    textAlign: 'center',
  },
});
