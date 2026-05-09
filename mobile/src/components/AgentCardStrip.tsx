// ============================================================
// BY ONE AYO — Agent Card Strip V2
// Scrollable horizontal persona cards with expandable detail panel
// Fixes stacking issue when 3+ agents are in debate
//
// FILE BARU — backup di AgentCard.tsx.bak
//
// Design:
//   - Compact strip: horizontal scrollable cards showing avatar + name + tension
//   - Tap card → expand detail panel below strip with full persona info
//   - Active agent has animated glow ring
//   - Only 1 card expanded at a time (accordion behavior)
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';
import type { AgentMode, AgentState } from '../types';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type AgentCardStripProps = {
  agents: AgentState[];
  activeAgentName?: string | null;
};

// --- Utility functions ---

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

function getInitial(name: string): string {
  return name.charAt(0).toUpperCase();
}

function getTrustLabel(trust: number): string {
  if (trust >= 75) return 'High Trust';
  if (trust >= 50) return 'Moderate';
  if (trust >= 25) return 'Low Trust';
  return 'Distrustful';
}

// --- Individual Compact Card (in the scrollable strip) ---

type CompactCardProps = {
  agent: AgentState;
  isActive: boolean;
  isSelected: boolean;
  onPress: () => void;
  glowAnim: Animated.Value;
};

function CompactCard({ agent, isActive, isSelected, onPress, glowAnim }: CompactCardProps) {
  const tensionColor = getTensionColor(agent.tension);
  const modeConfig = getModeConfig(agent.mode);

  const ringColor = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(108,92,231,0.2)', tensionColor],
  });

  const ringWidth = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1.5, 3],
  });

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.compactCard,
        isActive && styles.compactCardActive,
        isSelected && { borderColor: Colors.accent.primary + '80' },
      ]}
    >
      {/* Avatar with tension ring */}
      <Animated.View
        style={[
          styles.avatarRing,
          { borderColor: ringColor, borderWidth: ringWidth },
        ]}
      >
        <View style={[styles.avatar, { backgroundColor: tensionColor + '30' }]}>
          <Text style={[styles.avatarText, { color: tensionColor }]}>
            {getInitial(agent.name)}
          </Text>
        </View>
      </Animated.View>

      {/* Name + badges */}
      <View style={styles.compactInfo}>
        <Text style={styles.compactName} numberOfLines={1}>
          {agent.name}
        </Text>
        <View style={styles.compactBadges}>
          <View style={[styles.miniBadge, { backgroundColor: modeConfig.bg }]}>
            <Text style={[styles.miniBadgeText, { color: modeConfig.color }]}>
              {modeConfig.label}
            </Text>
          </View>
          <View style={[styles.miniBadge, { backgroundColor: tensionColor + '20' }]}>
            <View style={[styles.dot, { backgroundColor: tensionColor }]} />
            <Text style={[styles.miniBadgeText, { color: tensionColor }]}>
              {getTensionLabel(agent.tension)}
            </Text>
          </View>
        </View>
      </View>

      {/* Tension value */}
      <View style={styles.tensionValueContainer}>
        <Text style={[styles.tensionValue, { color: tensionColor }]}>
          {Math.round(agent.tension)}
        </Text>
      </View>
    </Pressable>
  );
}

// --- Expanded Detail Panel (shown below strip when card selected) ---

type DetailPanelProps = {
  agent: AgentState;
  isActive: boolean;
};

function DetailPanel({ agent, isActive }: DetailPanelProps) {
  const tensionColor = getTensionColor(agent.tension);
  const modeConfig = getModeConfig(agent.mode);
  const trustLabel = getTrustLabel(agent.trust_to_user);
  const alignmentLabel =
    agent.alignment > 40
      ? 'ALLY'
      : agent.alignment < -40
        ? 'OPPONENT'
        : 'NEUTRAL';
  const alignmentColor =
    agent.alignment > 40
      ? Colors.alignment.ally
      : agent.alignment < -40
        ? Colors.alignment.opponent
        : Colors.alignment.neutral;

  // Style info
  const styleLabel = agent.style.charAt(0).toUpperCase() + agent.style.slice(1);

  return (
    <View style={styles.detailPanel}>
      {/* Header row */}
      <View style={styles.detailHeader}>
        <View style={styles.detailAvatarContainer}>
          <View style={[styles.detailAvatar, { backgroundColor: tensionColor + '30' }]}>
            <Text style={[styles.detailAvatarText, { color: tensionColor }]}>
              {getInitial(agent.name)}
            </Text>
          </View>
          {isActive && (
            <View style={[styles.speakingBadge, { backgroundColor: Colors.accent.primary + '30' }]}>
              <View style={[styles.speakingDot, { backgroundColor: Colors.accent.primary }]} />
              <Text style={styles.speakingText}>Speaking</Text>
            </View>
          )}
        </View>
        <View style={styles.detailNameSection}>
          <Text style={styles.detailName}>{agent.name}</Text>
          <Text style={styles.detailStyle}>{styleLabel} Style</Text>
        </View>
      </View>

      {/* Stats grid */}
      <View style={styles.statsGrid}>
        {/* Tension */}
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Tension</Text>
          <View style={styles.statRow}>
            <Text style={[styles.statValue, { color: tensionColor }]}>
              {Math.round(agent.tension)}
            </Text>
            <View style={[styles.statBadge, { backgroundColor: tensionColor + '20' }]}>
              <Text style={[styles.statBadgeText, { color: tensionColor }]}>
                {getTensionLabel(agent.tension)}
              </Text>
            </View>
          </View>
          {/* Tension bar */}
          <View style={styles.statBarBg}>
            <View
              style={[
                styles.statBarFill,
                {
                  width: `${agent.tension}%`,
                  backgroundColor: tensionColor,
                },
              ]}
            />
          </View>
        </View>

        {/* Alignment */}
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Alignment</Text>
          <View style={styles.statRow}>
            <Text style={[styles.statValue, { color: alignmentColor }]}>
              {agent.alignment > 0 ? '+' : ''}
              {Math.round(agent.alignment)}
            </Text>
            <View style={[styles.statBadge, { backgroundColor: alignmentColor + '20' }]}>
              <Text style={[styles.statBadgeText, { color: alignmentColor }]}>
                {alignmentLabel}
              </Text>
            </View>
          </View>
          {/* Alignment bar — centered (0 in middle, -100 left, +100 right) */}
          <View style={styles.alignmentBarBg}>
            <View style={styles.alignmentCenter} />
            <View
              style={[
                styles.alignmentFill,
                {
                  width: `${Math.abs(agent.alignment) / 2}%`,
                  backgroundColor: alignmentColor,
                  alignSelf: agent.alignment >= 0 ? 'flex-end' : 'flex-start',
                },
              ]}
            />
          </View>
        </View>

        {/* Trust */}
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Trust</Text>
          <View style={styles.statRow}>
            <Text style={[styles.statValue, { color: Colors.accent.secondary }]}>
              {Math.round(agent.trust_to_user)}
            </Text>
            <Text style={styles.statSubtext}>{trustLabel}</Text>
          </View>
          <View style={styles.statBarBg}>
            <View
              style={[
                styles.statBarFill,
                {
                  width: `${agent.trust_to_user}%`,
                  backgroundColor: Colors.accent.secondary,
                },
              ]}
            />
          </View>
        </View>

        {/* Mode */}
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Mode</Text>
          <View style={styles.statRow}>
            <View style={[styles.modePill, { backgroundColor: modeConfig.bg }]}>
              <Text style={[styles.modePillText, { color: modeConfig.color }]}>
                {modeConfig.label}
              </Text>
            </View>
          </View>
          {/* Influence power */}
          <Text style={styles.influenceText}>
            Influence: {agent.influence_power} / Patience: {agent.patience}
          </Text>
        </View>
      </View>
    </View>
  );
}

// --- Main Component ---

export default function AgentCardStrip({
  agents,
  activeAgentName,
}: AgentCardStripProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Track glow animations per agent
  const glowAnims = useRef<Record<string, Animated.Value>>({});

  // Initialize glow anims for new agents
  useEffect(() => {
    agents.forEach((agent) => {
      if (!glowAnims.current[agent.id]) {
        glowAnims.current[agent.id] = new Animated.Value(0);
      }
    });
  }, [agents]);

  // Animate active agent glow
  useEffect(() => {
    agents.forEach((agent) => {
      const anim = glowAnims.current[agent.id];
      if (!anim) return;
      Animated.timing(anim, {
        toValue: agent.name === activeAgentName ? 1 : 0,
        duration: 400,
        useNativeDriver: false,
      }).start();
    });
  }, [agents, activeAgentName]);

  const handleCardPress = useCallback((agentId: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedId((prev) => (prev === agentId ? null : agentId));
  }, []);

  return (
    <View style={styles.container}>
      {/* Scrollable compact card strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        decelerationRate="fast"
        snapToInterval={0}
      >
        {agents.map((agent) => (
          <CompactCard
            key={agent.id}
            agent={agent}
            isActive={agent.name === activeAgentName}
            isSelected={expandedId === agent.id}
            onPress={() => handleCardPress(agent.id)}
            glowAnim={glowAnims.current[agent.id] || new Animated.Value(0)}
          />
        ))}
      </ScrollView>

      {/* Expanded detail panel */}
      {expandedId && (
        <DetailPanel
          agent={agents.find((a) => a.id === expandedId) || agents[0]}
          isActive={
            (agents.find((a) => a.id === expandedId)?.name || '') === activeAgentName
          }
        />
      )}
    </View>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
  },
  scrollContent: {
    gap: Spacing.sm,
    paddingRight: Spacing.lg, // trailing padding for scroll
  },

  // --- Compact Card ---
  compactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.default,
    borderRadius: 14,
    padding: Spacing.sm,
    gap: Spacing.sm,
    minWidth: 200,
    maxWidth: 260,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  compactCardActive: {
    backgroundColor: Colors.background.tertiary,
    shadowColor: Colors.accent.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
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
  compactInfo: {
    flex: 1,
    gap: 3,
  },
  compactName: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  compactBadges: {
    flexDirection: 'row',
    gap: 4,
  },
  miniBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  miniBadgeText: {
    fontSize: 8,
    fontWeight: Typography.fontWeight.bold as '700',
    letterSpacing: 0.3,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  tensionValueContainer: {
    minWidth: 30,
    alignItems: 'center',
  },
  tensionValue: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
  },

  // --- Detail Panel ---
  detailPanel: {
    backgroundColor: Colors.background.tertiary,
    borderRadius: 16,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.md,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  detailAvatarContainer: {
    position: 'relative',
  },
  detailAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailAvatarText: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.bold as '700',
  },
  speakingBadge: {
    position: 'absolute',
    bottom: -4,
    left: -4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  speakingDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  speakingText: {
    fontSize: 8,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.accent.primary,
    letterSpacing: 0.3,
  },
  detailNameSection: {
    flex: 1,
    gap: 2,
  },
  detailName: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },
  detailStyle: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
  },

  // --- Stats Grid ---
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: Colors.surface.default,
    borderRadius: 12,
    padding: Spacing.sm,
    gap: 6,
  },
  statLabel: {
    fontSize: 9,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  statValue: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold as '700',
  },
  statBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statBadgeText: {
    fontSize: 8,
    fontWeight: Typography.fontWeight.bold as '700',
    letterSpacing: 0.3,
  },
  statSubtext: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  statBarBg: {
    height: 4,
    backgroundColor: Colors.background.primary,
    borderRadius: 2,
    overflow: 'hidden',
  },
  statBarFill: {
    height: '100%',
    borderRadius: 2,
  },

  // Alignment bar (centered at 0)
  alignmentBarBg: {
    height: 4,
    backgroundColor: Colors.background.primary,
    borderRadius: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  alignmentCenter: {
    position: 'absolute',
    left: '50%',
    top: 0,
    width: 1,
    height: '100%',
    backgroundColor: Colors.text.muted + '40',
  },
  alignmentFill: {
    height: '100%',
    borderRadius: 2,
    position: 'absolute',
    top: 0,
  },

  // Mode
  modePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  modePillText: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold as '700',
    letterSpacing: 0.5,
  },
  influenceText: {
    fontSize: 9,
    color: Colors.text.muted,
    marginTop: 2,
  },
});
