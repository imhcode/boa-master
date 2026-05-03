// ============================================================
// BY ONE AYO -- Profile Screen
// User info, XP, achievements, settings, and account management
// ============================================================

import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import { useUserStore } from '../../../src/store/userStore';
import { useUIStore } from '../../../src/store/uiStore';
import { useAuthStore } from '../../../src/store/authStore';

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
  const insets = useSafeAreaInsets();
  const { xp, totalDebates, achievements, userState } = useUserStore();
  const { soundEnabled, hapticEnabled, language, toggleSound, toggleHaptic, setLanguage } = useUIStore();
  const { user, isAuthenticated, logout } = useAuthStore();

  const displayName = isAuthenticated && user ? user.displayName : 'Guest User';
  const userEmail = isAuthenticated && user ? user.email : null;
  const isGuest = isAuthenticated && user ? user.isGuest : true;

  const handleSignOut = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const handleLinkAccount = () => {
    // Navigate to login where guest can link email or Google
    router.push('/(auth)/login');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing.xxl }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Profile Header */}
      <View style={styles.profileHeader}>
        <View style={styles.avatar}>
          <Text style={styles.avatarEmoji}>👤</Text>
        </View>
        <Text style={styles.username}>{displayName}</Text>
        {userEmail ? (
          <Text style={styles.userEmail}>{userEmail}</Text>
        ) : null}
        <View style={styles.badgeRow}>
          {isGuest && (
            <View style={[styles.badge, styles.guestBadge]}>
              <Text style={styles.badgeText}>Guest</Text>
            </View>
          )}
          <Text style={styles.plan}>
            {userState.isPremium ? 'Premium' : 'Free Plan'}
          </Text>
        </View>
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

      {/* Link Account (guest only) */}
      {isGuest && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <Pressable style={styles.linkAccountButton} onPress={handleLinkAccount}>
            <Text style={styles.linkAccountText}>
              🔗 Link Email or Google Account
            </Text>
            <Text style={styles.linkAccountSubtext}>
              Save your debates and progress permanently
            </Text>
          </Pressable>
        </View>
      )}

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
        {/* Language Picker */}
        <View style={styles.settingRow}>
          <Text style={styles.settingLabel}>Bahasa Agent</Text>
          <View style={styles.languageButtons}>
            <Pressable
              style={[
                styles.languageButton,
                language === 'id' && styles.languageButtonActive,
              ]}
              onPress={() => setLanguage('id')}
            >
              <Text
                style={[
                  styles.languageButtonText,
                  language === 'id' && styles.languageButtonTextActive,
                ]}
              >
                Indonesia
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.languageButton,
                language === 'en' && styles.languageButtonActive,
              ]}
              onPress={() => setLanguage('en')}
            >
              <Text
                style={[
                  styles.languageButtonText,
                  language === 'en' && styles.languageButtonTextActive,
                ]}
              >
                English
              </Text>
            </Pressable>
          </View>
        </View>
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

      {/* Sign Out */}
      <Pressable style={styles.signOutButton} onPress={handleSignOut}>
        <Text style={styles.signOutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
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
  userEmail: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
    marginTop: Spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  badge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: 12,
  },
  guestBadge: {
    backgroundColor: Colors.surface.elevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  badgeText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.medium as '500',
    color: Colors.text.secondary,
  },
  plan: {
    fontSize: Typography.fontSize.md,
    color: Colors.accent.secondary,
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
  section: {
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  linkAccountButton: {
    backgroundColor: Colors.surface.elevated,
    borderRadius: 12,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.accent.primary,
  },
  linkAccountText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  linkAccountSubtext: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
    marginTop: Spacing.xs,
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
  signOutButton: {
    backgroundColor: Colors.surface.default,
    borderRadius: 12,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.error,
    marginTop: Spacing.md,
    marginBottom: Spacing.xxl,
  },
  signOutText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.error,
  },
  languageButtons: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  languageButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  languageButtonActive: {
    backgroundColor: Colors.accent.primary,
    borderColor: Colors.accent.primary,
  },
  languageButtonText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
  },
  languageButtonTextActive: {
    color: '#fff',
    fontWeight: Typography.fontWeight.semibold as '600',
  },
});
