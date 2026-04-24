// ============================================================
// BY ONE AYO -- Profile Screen
// User info, XP, achievements, and settings
// ============================================================

import { Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { useUserStore } from '../../src/store/userStore';
import { useUIStore } from '../../src/store/uiStore';

function SettingToggle({
  label,
  value,
  onToggle,
}: {
  label: string;
  value: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable style={styles.settingRow} onPress={onToggle}>
      <Text style={styles.settingLabel}>{label}</Text>
      <View style={[styles.toggle, value && styles.toggleOn]}>
        <Text style={styles.toggleText}>{value ? 'ON' : 'OFF'}</Text>
      </View>
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { xp, totalDebates, achievements, userState } = useUserStore();
  const { soundEnabled, hapticEnabled, toggleSound, toggleHaptic } = useUIStore();

  return (
    <View style={styles.container}>
      {/* Profile Header */}
      <View style={styles.profileHeader}>
        <View style={styles.avatar}>
          <Text style={styles.avatarEmoji}>👤</Text>
        </View>
        <Text style={styles.username}>Guest User</Text>
        <Text style={styles.plan}>
          {userState.isPremium ? 'Premium' : 'Free Plan'}
        </Text>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{totalDebates}</Text>
          <Text style={styles.statLabel}>Debates</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{xp}</Text>
          <Text style={styles.statLabel}>Total XP</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{achievements.length}</Text>
          <Text style={styles.statLabel}>Badges</Text>
        </View>
      </View>

      {/* Achievements */}
      <Text style={styles.sectionTitle}>Achievements</Text>
      <View style={styles.achievementList}>
        {achievements.length === 0 ? (
          <Text style={styles.emptyText}>
            No achievements yet. Win debates to earn badges!
          </Text>
        ) : (
          achievements.map((id) => (
            <View key={id} style={styles.achievementChip}>
              <Text style={styles.achievementText}>🏅 {id}</Text>
            </View>
          ))
        )}
      </View>

      {/* Settings */}
      <Text style={styles.sectionTitle}>Settings</Text>
      <View style={styles.settingsContainer}>
        <SettingToggle
          label="Sound Effects"
          value={soundEnabled}
          onToggle={toggleSound}
        />
        <SettingToggle
          label="Haptic Feedback"
          value={hapticEnabled}
          onToggle={toggleHaptic}
        />
      </View>

      {/* Rate Limit Info */}
      {!userState.isPremium && (
        <View style={styles.rateLimitBox}>
          <Text style={styles.rateLimitText}>
            Free: 5 debates per day
          </Text>
          <Pressable style={styles.upgradeButton}>
            <Text style={styles.upgradeText}>Upgrade to Premium</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  profileHeader: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.surface.elevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.accent.primary,
    marginBottom: Spacing.md,
  },
  avatarEmoji: {
    fontSize: 32,
  },
  username: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },
  plan: {
    fontSize: Typography.fontSize.md,
    color: Colors.accent.secondary,
    marginTop: Spacing.xs,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface.default,
    borderRadius: 12,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statValue: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },
  statLabel: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  achievementList: {
    marginBottom: Spacing.xl,
  },
  emptyText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
    fontStyle: 'italic',
  },
  achievementChip: {
    backgroundColor: Colors.surface.default,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  achievementText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
  },
  settingsContainer: {
    marginBottom: Spacing.xl,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.surface.default,
    borderRadius: 12,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  settingLabel: {
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
  },
  toggle: {
    backgroundColor: Colors.background.tertiary,
    borderRadius: 16,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    minWidth: 48,
    alignItems: 'center',
  },
  toggleOn: {
    backgroundColor: Colors.accent.primary,
  },
  toggleText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },
  rateLimitBox: {
    backgroundColor: Colors.surface.elevated,
    borderRadius: 12,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rateLimitText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  upgradeButton: {
    backgroundColor: Colors.accent.tertiary,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
  },
  upgradeText: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
});
