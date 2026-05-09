// ============================================================
// BY ONE AYO -- Leaderboard Screen (Coming Soon)
// Global weekly/all-time rankings — not yet available
// ============================================================

import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom + Spacing.xxl }]}>
      {/* Icon */}
      <View style={styles.iconWrap}>
        <Ionicons name="trophy-outline" size={64} color={Colors.accent.primary} />
        <View style={styles.badge}>
          <Ionicons name="lock-closed" size={14} color={Colors.background.primary} />
        </View>
      </View>

      {/* Text */}
      <Text style={styles.title}>Coming Soon</Text>
      <Text style={styles.subtitle}>Peringkat Global Mingguan</Text>
      <Text style={styles.description}>
        Fitur leaderboard sedang dalam pengembangan.{'\n'}
        Bakal ada ranking score, survive terlama,{'\n'}
        dan ally terbanyak!
      </Text>

      {/* Teaser chips */}
      <View style={styles.chipRow}>
        <View style={styles.chip}>
          <Ionicons name="star" size={12} color={Colors.warning} />
          <Text style={styles.chipText}>Score</Text>
        </View>
        <View style={styles.chip}>
          <Ionicons name="shield" size={12} color={Colors.accent.secondary} />
          <Text style={styles.chipText}>Survive</Text>
        </View>
        <View style={styles.chip}>
          <Ionicons name="people" size={12} color={Colors.success} />
          <Text style={styles.chipText}>Ally</Text>
        </View>
      </View>
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },

  iconWrap: {
    position: 'relative',
    marginBottom: Spacing.xl,
  },
  badge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: Colors.accent.primary,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  title: {
    fontSize: Typography.fontSize.hero || 28,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.accent.primary,
    marginBottom: Spacing.md,
  },
  description: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: Spacing.xl,
  },

  chipRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
    fontWeight: Typography.fontWeight.medium as '500',
  },
});
