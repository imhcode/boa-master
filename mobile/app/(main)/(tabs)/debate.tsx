// ============================================================
// BY ONE AYO — Debate Screen v2 (Stitch Design)
// Tab: Debate (home screen)
// Material Design 3 Dark + Glass Morphism + Neon Accents
// ============================================================

import { router } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform } from 'react-native';

import Stitch from '../../../src/theme/stitch';
import Spacing from '../../../src/theme/spacing';
import { useUserStore } from '../../../src/store/userStore';
import { useUIStore } from '../../../src/store/uiStore';
import apiClient from '../../../src/utils/api';
import { getOrCreateDeviceId } from '../../../src/utils/deviceId';

import { useAuthStore } from '../../../src/store/authStore';

// ── Mode data ─────────────────────────────────────────────────

interface DebateMode {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  route: string;
  badge?: string;
}

const DEBATE_MODES: DebateMode[] = [
  {
    key: '1v1',
    icon: 'flash',
    title: '1v1 Debate',
    subtitle: 'Classic — you vs 1 AI opponent',
    route: '/(main)/idea-input',
  },
  {
    key: 'ally',
    icon: 'people',
    title: 'Ally Mode',
    subtitle: 'Pick 1 ally + fight 2-3 opponents',
    route: '/(main)/idea-input?mode=ally',
    badge: 'NEW',
  },
  {
    key: 'multi',
    icon: 'flame',
    title: 'Free-for-All',
    subtitle: '2-4 agents, no allies — pure chaos',
    route: '/(main)/idea-input?mode=multi',
  },
  {
    key: 'brainstorm',
    icon: 'bulb',
    title: 'Brainstorm',
    subtitle: 'Collaborate with AI to refine ideas',
    route: '/(main)/brainstorm-setup',
  },
];

// ── Glass blur fallback (web doesn't support BlurView) ──

function GlassBlur({ style, children }: { style?: any; children?: ReactNode }) {
  if (Platform.OS === 'web') {
    return <View style={[style, { backgroundColor: Stitch.glass.bg }]}>{children}</View>;
  }
  return (
    <BlurView intensity={10} tint="dark" style={style}>
      {children}
    </BlurView>
  );
}

// ── Pro Tips ──────────────────────────────────────────────────

const PRO_TIPS = [
  '"Gunakan logika deduktif untuk mematahkan argumen musuh di level 10."',
  '"Saat tension naik, pilih Calm — bukan Counter. Emosi menang, logika kalah."',
  '"Ally yang alignment-nya tinggi bisa membantu defend argumenmu."',
  '"Perhatikan telegraph sebelum Auto Attack — itu sinyal bahaya."',
  '"Coalition attack bisa terjadi kapan saja. Jangan abaikan 2 musuh sekaligus."',
];

// ── Component ─────────────────────────────────────────────────

export default function DebateScreen() {
  const { totalDebates, xp, winRate, level, isLoadingStats, fetchStats } = useUserStore();
  const language = useUIStore((s) => s.language);
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const avatarEmoji = isAuthenticated && user ? (user as any).avatarEmoji ?? '👤' : '👤';
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const [quickMatching, setQuickMatching] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    fetchStats();
    const interval = setInterval(() => {
      setTipIndex((prev) => (prev + 1) % PRO_TIPS.length);
    }, 8000);
    return () => clearInterval(interval);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleQuickMatch = useCallback(async () => {
    if (quickMatching) return;
    setQuickMatching(true);
    try {
      const deviceId = await getOrCreateDeviceId();
      const { data } = await apiClient.post<{ id: string; userId?: string }>(
        '/debate/quickmatch',
        {},
        { headers: { 'x-device-id': deviceId }, skipAuth: true, timeout: 15000 },
      );
      const userIdParam = data.userId ? `?userId=${encodeURIComponent(data.userId)}` : '';
      router.push(`/(main)/debate/${data.id}${userIdParam}`);
    } catch {
      // Silently fail — user can retry
    } finally {
      setQuickMatching(false);
    }
  }, [quickMatching]);

  const handleModePress = useCallback((route: string) => {
    router.push(route as any);
  }, []);

  const handleSettingsPress = useCallback(() => {
    router.push('/(main)/(tabs)/profile' as any);
  }, []);

  const isWide = screenWidth >= 640;

  return (
    <View style={s.root}>
      <ScrollView
        style={s.scrollView}
        contentContainerStyle={[s.scrollContent, { paddingBottom: insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ── */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <View style={s.avatarWrap}>
              <View style={s.avatarCircle}>
                <Text style={s.avatarEmoji}>{avatarEmoji}</Text>
              </View>
              <View style={s.levelPill}>
                <Text style={s.levelPillText}>Lv.{level}</Text>
              </View>
            </View>
            <View style={s.headerTitles}>
              <Text style={s.headerTitle}>BY ONE AYO</Text>
              <Text style={s.headerSubtitle}>
                {language === 'id' ? 'Mesin Debat AI' : 'AI Debate Engine'}
              </Text>
            </View>
          </View>
          <Pressable
            style={s.settingsBtn}
            hitSlop={8}
            onPress={handleSettingsPress}
            android_ripple={{ color: 'rgba(255,255,255,0.1)', borderless: true }}
          >
            <Ionicons name="settings-outline" size={22} color={Stitch.text.outline} />
          </Pressable>
        </View>

        {/* ── Stats Row ── */}
        <View style={s.statsRow}>
          {/* Debates */}
          <View style={s.glassCard}>
            <Text style={s.statValue}>
              {isLoadingStats ? '...' : totalDebates}
            </Text>
            <Text style={s.statLabel}>DEBATES</Text>
          </View>
          {/* XP */}
          <View style={[s.glassCard, s.xpCard]}>
            <View style={s.xpBar}>
              <View style={[s.xpBarFill, { width: '33%' }]} />
            </View>
            <Text style={s.statValueTertiary}>
              {isLoadingStats ? '...' : xp}
            </Text>
            <Text style={s.statLabel}>XP</Text>
          </View>
          {/* Win Rate */}
          <View style={s.glassCard}>
            <Text style={s.statValue}>
              {isLoadingStats ? '...' : `${Math.round(winRate)}%`}
            </Text>
            <Text style={s.statLabel}>WIN RATE</Text>
          </View>
        </View>

        {/* ── Quick Match — Hero CTA ── */}
        <Pressable
          onPress={handleQuickMatch}
          disabled={quickMatching}
          style={s.quickMatchWrap}
          android_ripple={{ color: 'rgba(255,255,255,0.15)', borderless: false }}
        >
          <LinearGradient
            colors={[Stitch.primary.container, Stitch.secondary.container]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={s.quickMatchGradient}
          >
            {/* Decorative blur circle */}
            <View style={s.quickMatchDecorCircle} />
            <View style={s.quickMatchContent}>
              <View style={s.quickMatchTextGroup}>
                <Text style={s.quickMatchTitle}>
                  {quickMatching ? 'Matching...' : 'Quick Match'}
                </Text>
                <Text style={s.quickMatchSub}>
                  {language === 'id' ? 'Langsung masuk arena' : 'Jump straight into the arena'}
                </Text>
              </View>
              <View style={s.quickMatchCircle}>
                <Ionicons
                  name={quickMatching ? 'hourglass' : 'chevron-forward'}
                  size={28}
                  color="#fff"
                />
              </View>
            </View>
          </LinearGradient>
        </Pressable>

        {/* ── Mode Selection ── */}
        <View style={s.sectionHeader}>
          <Text style={s.sectionTitle}>
            {language === 'id' ? 'Pilih Mode' : 'Choose Mode'}
          </Text>
          <Text style={s.sectionVersion}>Digital Arena v1.0</Text>
        </View>

        <View style={[s.modeGrid, isWide && s.modeGridWide]}>
          {DEBATE_MODES.map((mode) => {
            const accentColor = Stitch.mode[mode.key as keyof typeof Stitch.mode];
            const powerBg = Stitch.powerSquare[mode.key as keyof typeof Stitch.powerSquare];

            return (
              <Pressable
                key={mode.key}
                style={[s.modeCard, isWide && s.modeCardWide]}
                onPress={() => handleModePress(mode.route)}
                android_ripple={{ color: 'rgba(255,255,255,0.08)', borderless: false }}
              >
                {/* Glass background */}
                <GlassBlur style={StyleSheet.absoluteFill} />
                <View style={s.modeCardInner}>
                  {/* Left accent bar */}
                  <View style={[s.modeAccentBar, { backgroundColor: accentColor }]} />

                  {/* Power square icon */}
                  <View style={[s.powerSquare, { backgroundColor: powerBg }]}>
                    <Ionicons name={mode.icon} size={22} color={accentColor} />
                  </View>

                  {/* Text */}
                  <View style={s.modeTextWrap}>
                    <View style={s.modeTitleRow}>
                      <Text style={s.modeTitle}>{mode.title}</Text>
                      {mode.badge ? (
                        <View style={[s.modeBadge, { backgroundColor: accentColor }]}>
                          <Text style={s.modeBadgeText}>{mode.badge}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={s.modeSubtitle}>{mode.subtitle}</Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* ── Pro Tip Canvas ── */}
        <View style={s.proTipCard}>
          <GlassBlur style={StyleSheet.absoluteFill} />
          <View style={s.proTipContent}>
            <Text style={s.proTipLabel}>PRO TIP</Text>
            <Text style={s.proTipText}>{PRO_TIPS[tipIndex]}</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

// ── Styles v2 (Stitch Design) ────────────────────────────────

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Stitch.bg.base,
  },

  scrollView: {
    flex: 1,
  },

  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xxl + Spacing.md,
  },

  // ── Header ──
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Stitch.bg.highest,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(210, 187, 255, 0.3)',
  },
  avatarEmoji: {
    fontSize: 20,
  },
  levelPill: {
    position: 'absolute',
    bottom: -4,
    right: -6,
    backgroundColor: Stitch.primary.container,
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 2,
    borderColor: Stitch.bg.base,
  },
  levelPillText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '900',
  },
  headerTitles: {
    flexDirection: 'column',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: Stitch.primary.dim,
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    color: Stitch.text.outline,
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginTop: -2,
  },
  settingsBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },

  // ── Stats Row ──
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: Spacing.lg,
  },
  glassCard: {
    flex: 1,
    backgroundColor: Stitch.glass.bg,
    borderRadius: 12,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Stitch.glass.border,
  },
  xpCard: {
    position: 'relative',
    overflow: 'hidden',
  },
  xpBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255, 185, 95, 0.2)',
  },
  xpBarFill: {
    height: 3,
    backgroundColor: Stitch.tertiary.default,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: Stitch.text.onBackground,
    letterSpacing: -0.5,
  },
  statValueTertiary: {
    fontSize: 20,
    fontWeight: '700',
    color: Stitch.tertiary.default,
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Stitch.text.outline,
    textTransform: 'uppercase',
    letterSpacing: 2,
    marginTop: 2,
  },

  // ── Quick Match CTA ──
  quickMatchWrap: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: Spacing.xl,
    shadowColor: Stitch.primary.container,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },
  quickMatchGradient: {
    padding: Spacing.lg + 4,
    position: 'relative',
    overflow: 'hidden',
  },
  quickMatchDecorCircle: {
    position: 'absolute',
    right: -30,
    top: -30,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  quickMatchContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quickMatchTextGroup: {
    flex: 1,
  },
  quickMatchTitle: {
    fontSize: 22,
    fontWeight: '600',
    color: '#fff',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  quickMatchSub: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
  },
  quickMatchCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Section Header ──
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '500',
    color: Stitch.text.onBackground,
  },
  sectionVersion: {
    fontSize: 10,
    fontWeight: '700',
    color: Stitch.primary.default,
    textTransform: 'uppercase',
    letterSpacing: 2,
  },

  // ── Mode Grid ──
  modeGrid: {
    gap: Spacing.md,
    marginBottom: Spacing.xl,
  },
  modeGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  modeCard: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Stitch.glass.border,
  },
  modeCardWide: {
    width: '48%',
  },
  modeCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: Spacing.md,
    backgroundColor: Stitch.glass.bg,
  },
  modeAccentBar: {
    position: 'absolute',
    left: 0,
    top: '25%',
    bottom: '25%',
    width: 2,
    borderRadius: 1,
  },
  powerSquare: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTextWrap: {
    flex: 1,
  },
  modeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  modeTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: Stitch.text.onBackground,
  },
  modeSubtitle: {
    fontSize: 12,
    color: Stitch.text.outline,
  },
  modeBadge: {
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  modeBadgeText: {
    fontSize: 8,
    fontWeight: '900',
    color: Stitch.secondary.onContainer,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // ── Pro Tip Canvas ──
  proTipCard: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Stitch.glass.border,
    height: 140,
  },
  proTipContent: {
    flex: 1,
    backgroundColor: Stitch.glass.bg,
    justifyContent: 'flex-end',
    padding: Spacing.lg,
  },
  proTipLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Stitch.primary.dim,
    letterSpacing: 2,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  proTipText: {
    fontSize: 14,
    fontStyle: 'italic',
    color: Stitch.text.onBackground,
    lineHeight: 20,
  },
});
