// ============================================================
// BY ONE AYO — Grade Badge Component
// Large circular badge with grade letter and glow effects
// ============================================================

import { StyleSheet, Text, View } from 'react-native';

import Colors from '../theme/colors';
import Typography from '../theme/typography';

type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

type GradeBadgeProps = {
  grade: Grade;
};

const GRADE_CONFIG: Record<
  Grade,
  { color: string; glow: string; bg: string }
> = {
  S: { color: '#ffd700', glow: 'rgba(255, 215, 0, 0.4)', bg: 'rgba(255, 215, 0, 0.15)' },
  A: { color: '#a855f7', glow: 'rgba(168, 85, 247, 0.4)', bg: 'rgba(168, 85, 247, 0.15)' },
  B: { color: '#00b894', glow: 'transparent', bg: 'rgba(0, 184, 148, 0.1)' },
  C: { color: '#fdcb6e', glow: 'transparent', bg: 'rgba(253, 203, 110, 0.1)' },
  D: { color: '#e17055', glow: 'transparent', bg: 'rgba(225, 112, 85, 0.1)' },
  F: { color: '#d63031', glow: 'transparent', bg: 'rgba(214, 48, 49, 0.1)' },
};

export default function GradeBadge({ grade }: GradeBadgeProps) {
  const config = GRADE_CONFIG[grade];
  const hasGlow = grade === 'S' || grade === 'A';

  return (
    <View style={styles.wrapper}>
      {/* Glow ring for S and A */}
      {hasGlow && (
        <View style={[styles.glowRing, { backgroundColor: config.glow }]} />
      )}

      {/* Badge circle */}
      <View
        style={[
          styles.badge,
          { backgroundColor: config.bg, borderColor: config.color },
          hasGlow && { borderWidth: 2 },
        ]}
      >
        <Text style={[styles.letter, { color: config.color }]}>
          {grade}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowRing: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    opacity: 0.6,
  },
  badge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  letter: {
    fontSize: Typography.fontSize.hero,
    fontWeight: Typography.fontWeight.bold as '700',
  },
});
