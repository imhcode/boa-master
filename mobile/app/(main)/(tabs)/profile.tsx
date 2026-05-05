// ============================================================
// BY ONE AYO -- Profile Screen
// User info, XP, achievements, settings, and account management
// ============================================================

import { useState, useEffect, useCallback } from 'react';
import { router } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Modal,
  ActivityIndicator,
  FlatList,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import { useUserStore } from '../../../src/store/userStore';
import { useUIStore } from '../../../src/store/uiStore';
import { useAuthStore } from '../../../src/store/authStore';
import apiClient from '../../../src/utils/api';

// ── Emoji options for avatar ───────────────────────────────────

const AVATAR_EMOJIS = [
  '👤', '🦊', '🐺', '🦁', '🐯', '🦅', '🐉', '🧙',
  '🥷', '🤖', '👾', '🎭', '🧠', '⚡', '🔥', '💎',
  '🛡️', '⚔️', '🎯', '🏆', '👑', '🌟', '🌀', '🦇',
];

// ── Sub-components ─────────────────────────────────────────────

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

// ── Main Screen ────────────────────────────────────────────────

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { xp, totalDebates, achievements, userState, fetchStats } = useUserStore();
  const { soundEnabled, hapticEnabled, language, toggleSound, toggleHaptic, setLanguage } = useUIStore();
  const { user, isAuthenticated, logout, updateProfile } = useAuthStore();

  // Edit name state
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [saving, setSaving] = useState(false);

  // Avatar picker state
  const [avatarPickerVisible, setAvatarPickerVisible] = useState(false);

  // Rate limit state
  const [rateLimitInfo, setRateLimitInfo] = useState<{ debatesUsed: number; debatesMax: number } | null>(null);

  const displayName = isAuthenticated && user ? user.displayName : 'Guest User';
  const userEmail = isAuthenticated && user ? user.email : null;
  const isGuest = isAuthenticated && user ? user.isGuest : true;
  const avatarEmoji = isAuthenticated && user ? (user as any).avatarEmoji ?? '👤' : '👤';

  // ── Fetch stats & rate limit on mount ────────────────────────

  useEffect(() => {
    fetchStats();
    fetchRateLimit();
  }, []);

  const fetchRateLimit = useCallback(async () => {
    try {
      const { data } = await apiClient.get<any>('/rate-limit/info', { timeout: 5000 });
      setRateLimitInfo({
        debatesUsed: data.debatesUsed ?? 0,
        debatesMax: data.debatesMax ?? 5,
      });
    } catch {
      // Non-critical
    }
  }, []);

  // ── Handlers ─────────────────────────────────────────────────

  const handleSignOut = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const handleLinkAccount = () => {
    router.push('/(auth)/login');
  };

  const handleEditName = () => {
    setNameInput(displayName);
    setEditingName(true);
  };

  const handleSaveName = async () => {
    const trimmed = nameInput.trim();
    if (trimmed.length < 2) {
      Alert.alert('Error', 'Name must be at least 2 characters');
      return;
    }
    setSaving(true);
    try {
      const { data } = await apiClient.patch<{ success: boolean; displayName: string }>(
        '/auth/profile',
        { displayName: trimmed },
      );
      updateProfile({ displayName: data.displayName });
      setEditingName(false);
    } catch (err: any) {
      Alert.alert('Error', err?.message ?? 'Failed to update name');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectAvatar = async (emoji: string) => {
    setAvatarPickerVisible(false);
    try {
      const { data } = await apiClient.patch<{ success: boolean; avatarEmoji: string | null }>(
        '/auth/profile',
        { avatarEmoji: emoji },
      );
      updateProfile({ avatarUrl: `emoji:${emoji}` } as any);
      // Also update local avatarEmoji via a trick — store in profile
      (useAuthStore.getState().user as any).avatarEmoji = emoji;
      useAuthStore.setState({ user: { ...useAuthStore.getState().user! } });
    } catch {
      // Non-critical
    }
  };

  // ── Render ───────────────────────────────────────────────────

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Header */}
        <View style={styles.profileHeader}>
          <Pressable style={styles.avatar} onPress={() => setAvatarPickerVisible(true)}>
            <Text style={styles.avatarEmojiText}>{avatarEmoji}</Text>
            <View style={styles.avatarEditBadge}>
              <Ionicons name="pencil" size={10} color="#fff" />
            </View>
          </Pressable>

          {editingName ? (
            <View style={styles.nameEditRow}>
              <TextInput
                style={styles.nameInput}
                value={nameInput}
                onChangeText={setNameInput}
                maxLength={30}
                autoFocus
                placeholder="Display name"
                placeholderTextColor={Colors.text.muted}
              />
              <Pressable
                style={[styles.nameSaveBtn, saving && styles.nameSaveBtnDisabled]}
                onPress={handleSaveName}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="checkmark" size={18} color="#fff" />
                )}
              </Pressable>
              <Pressable style={styles.nameCancelBtn} onPress={() => setEditingName(false)}>
                <Ionicons name="close" size={16} color={Colors.text.muted} />
              </Pressable>
            </View>
          ) : (
            <Pressable style={styles.nameRow} onPress={handleEditName}>
              <Text style={styles.username}>{displayName}</Text>
              <Ionicons name="pencil" size={14} color={Colors.text.muted} />
            </Pressable>
          )}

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
          <Ionicons name="chatbubbles-outline" size={16} color={Colors.accent.primary} />
          <Text style={styles.statValue}>{totalDebates}</Text>
          <Text style={styles.statLabel}>Debates</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="star-outline" size={16} color={Colors.accent.secondary} />
          <Text style={styles.statValue}>{xp}</Text>
          <Text style={styles.statLabel}>Total XP</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="ribbon-outline" size={16} color={Colors.accent.tertiary} />
          <Text style={styles.statValue}>{achievements.length}</Text>
          <Text style={styles.statLabel}>Badges</Text>
        </View>
      </View>

        {/* Link Account (guest only) */}
        {isGuest && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Account</Text>
            <Pressable style={styles.linkAccountButton} onPress={handleLinkAccount}>
              <View style={styles.linkAccountRow}>
                <Ionicons name="link" size={20} color={Colors.accent.primary} />
                <Text style={styles.linkAccountText}>
                  Link Email or Google Account
                </Text>
              </View>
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
              <Ionicons name="ribbon" size={16} color={Colors.warning} style={{ marginRight: 6 }} />
              <Text style={styles.achievementText}>{id}</Text>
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
          {/* Language Picker — expanded label */}
          <View style={styles.settingRow}>
            <View style={styles.settingLabelGroup}>
              <Text style={styles.settingLabel}>Bahasa</Text>
              <Text style={styles.settingSublabel}>Debate & Brainstorm</Text>
            </View>
            <View style={styles.languageButtons}>
              <Pressable
                style={[
                  styles.languageButton,
                  language === 'id' && styles.languageButtonActive,
                ]}
                onPress={() => setLanguage('id')}
              >
                <Text style={[styles.languageButtonText, language === 'id' && styles.languageButtonTextActive]}>
                  ID
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.languageButton,
                  language === 'en' && styles.languageButtonActive,
                ]}
                onPress={() => setLanguage('en')}
              >
                <Text style={[styles.languageButtonText, language === 'en' && styles.languageButtonTextActive]}>
                  EN
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Rate Limit Info */}
        {!userState.isPremium && (
          <View style={styles.rateLimitBox}>
            <Text style={styles.rateLimitText}>
              {rateLimitInfo
                ? `${rateLimitInfo.debatesUsed}/${rateLimitInfo.debatesMax} debates today`
                : 'Loading rate limit...'}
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

      {/* Avatar Emoji Picker Modal */}
      <Modal
        visible={avatarPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAvatarPickerVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Choose Avatar</Text>
            <FlatList
              data={AVATAR_EMOJIS}
              numColumns={6}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.emojiCell}
                  onPress={() => handleSelectAvatar(item)}
                >
                  <Text style={styles.emojiCellText}>{item}</Text>
                </Pressable>
              )}
            />
            <Pressable
              style={styles.modalCloseBtn}
              onPress={() => setAvatarPickerVisible(false)}
            >
              <Text style={styles.modalCloseBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

// ── Styles ─────────────────────────────────────────────────────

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

  // Header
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
  avatarEmojiText: {
    fontSize: 32,
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  username: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    marginRight: Spacing.xs,
  },
  nameEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  nameInput: {
    flex: 1,
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
    backgroundColor: Colors.surface.default,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.accent.primary,
  },
  nameSaveBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameSaveBtnDisabled: {
    opacity: 0.5,
  },
  nameCancelBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface.default,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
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

  // Stats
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

  // Sections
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
  linkAccountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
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

  // Settings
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
  settingLabelGroup: {
    flex: 1,
  },
  settingLabel: {
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
  },
  settingSublabel: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    marginTop: 1,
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

  // Language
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

  // Rate limit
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

  // Sign out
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

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalContent: {
    backgroundColor: Colors.background.secondary,
    borderRadius: 16,
    padding: Spacing.lg,
    width: '85%',
    maxWidth: 360,
  },
  modalTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  emojiCell: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    margin: 2,
    backgroundColor: Colors.surface.default,
  },
  emojiCellText: {
    fontSize: 28,
  },
  modalCloseBtn: {
    marginTop: Spacing.md,
    backgroundColor: Colors.surface.elevated,
    borderRadius: 8,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalCloseBtnText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    fontWeight: Typography.fontWeight.medium as '500',
  },
});
