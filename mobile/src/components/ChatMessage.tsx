// ============================================================
// BY ONE AYO — Chat Message Component
// Renders a single message in the debate chat: user, agent, or system
// ============================================================

import { View, Text, StyleSheet } from 'react-native';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';
import type { DebateMessage } from '../types';
import MentionHighlight from './MentionHighlight';

// --- Persona color map for avatar backgrounds ---
const PERSONA_COLORS: Record<string, string> = {
  CEO: '#e17055',
  Investor: '#fdcb6e',
  Skeptic: '#636e72',
  Optimist: '#00b894',
  Professor: '#6c5ce7',
  Empath: '#fd79a8',
  Architect: '#00cec9',
  Developer: '#0984e3',
  Hacker: '#d63031',
  Activist: '#e84393',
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

function getPersonaColor(name: string): string {
  return PERSONA_COLORS[name] ?? Colors.accent.primary;
}

function getEmotionBadge(type: string, strength: string): { label: string; color: string } | null {
  if (type === 'attack' || type === 'counter') {
    if (strength === 'critical') return { label: 'CRITICAL', color: Colors.error };
    if (strength === 'high') return { label: 'STRONG', color: Colors.tension.heated };
    return { label: 'attack', color: Colors.tension.engaged };
  }
  if (type === 'defend') return { label: 'DEFEND', color: Colors.action.defend };
  if (type === 'calm') return { label: 'CALM', color: Colors.action.calm };
  return null;
}

type ChatMessageProps = {
  message: DebateMessage;
  isStreaming?: boolean;
};

function getActionColor(type: string): string {
  if (type in Colors.action) return Colors.action[type as keyof typeof Colors.action];
  return Colors.text.muted;
}

export default function ChatMessage({ message, isStreaming }: ChatMessageProps) {
  if (message.role === 'system') {
    return (
      <View style={styles.systemRow}>
        <View style={styles.systemBubble}>
          <Text style={styles.systemText}>{message.message}</Text>
        </View>
      </View>
    );
  }

  if (message.role === 'user') {
    return (
      <View style={styles.userRow}>
        <View style={styles.userBubble}>
          <Text style={styles.userText}>{message.message}</Text>
          {message.type !== 'normal' && (() => {
            const color = getActionColor(message.type);
            return (
              <View style={[styles.actionBadge, { backgroundColor: color + '30' }]}>
                <Text style={[styles.actionBadgeText, { color }]}>
                  {message.type === 'walk_out' ? 'walk out' : message.type}
                </Text>
              </View>
            );
          })()}
        </View>
      </View>
    );
  }

  // Agent message
  const agentColor = getPersonaColor(message.agentName ?? '');
  const badge = getEmotionBadge(message.type, message.strength);

  return (
    <View style={styles.agentRow}>
      {/* Avatar */}
      <View style={[styles.avatar, { backgroundColor: agentColor + '25' }]}>
        <Text style={[styles.avatarInitials, { color: agentColor }]}>
          {getInitials(message.agentName ?? '?')}
        </Text>
      </View>

      {/* Content */}
      <View style={styles.agentContent}>
        {/* Name + badge row */}
        <View style={styles.agentMetaRow}>
          <Text style={styles.agentName}>{message.agentName}</Text>
          {badge && (
            <View style={[styles.emotionBadge, { backgroundColor: badge.color + '25' }]}>
              <Text style={[styles.emotionBadgeText, { color: badge.color }]}>
                {badge.label}
              </Text>
            </View>
          )}
        </View>

        {/* Message bubble */}
        <View
          style={[
            styles.agentBubble,
            message.clash && styles.clashBubble,
          ]}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <MentionHighlight
              content={message.message}
              style={styles.agentText}
              agentColors={PERSONA_COLORS}
            />
            {isStreaming && <Text style={styles.cursor}>|</Text>}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // System message
  systemRow: {
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xl,
  },
  systemBubble: {
    backgroundColor: Colors.surface.elevated,
    borderRadius: 12,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  systemText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    textAlign: 'center',
  },

  // User message
  userRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  userBubble: {
    backgroundColor: Colors.accent.primary,
    borderRadius: 16,
    borderTopRightRadius: 4,
    maxWidth: '80%',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  userText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    lineHeight: Typography.lineHeight.md,
  },
  actionBadge: {
    alignSelf: 'flex-end',
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
  },
  actionBadgeText: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semibold as '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // Agent message
  agentRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
    gap: Spacing.sm,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xs,
  },
  avatarInitials: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold as '700',
  },
  agentContent: {
    flex: 1,
    maxWidth: '80%',
  },
  agentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: 2,
  },
  agentName: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  emotionBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 1,
    borderRadius: 4,
  },
  emotionBadgeText: {
    fontSize: 9,
    fontWeight: Typography.fontWeight.bold as '700',
    letterSpacing: 0.3,
  },
  agentBubble: {
    backgroundColor: Colors.surface.default,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  clashBubble: {
    borderColor: Colors.clash.glow,
    borderWidth: 1.5,
    shadowColor: Colors.clash.glow,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
  agentText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    lineHeight: Typography.lineHeight.md,
  },
  cursor: {
    color: Colors.text.muted,
  },
});
