// ============================================================
// BY ONE AYO — Debate Header Component
// Topic (expandable), turn counter, agent status dots, phase indicator
// ============================================================

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';
import type { AgentState, SessionPhase } from '../types';

type DebateHeaderProps = {
  topic: string;
  turn: number;
  phase: SessionPhase;
  agents: AgentState[];
};

function getPhaseLabel(phase: SessionPhase): { text: string; color: string } {
  switch (phase) {
    case 'agent_turn':
      return { text: 'Agent Speaking', color: Colors.text.secondary };
    case 'user_turn':
      return { text: 'Your Turn', color: Colors.success };
    case 'clash':
      return { text: 'CLASH!', color: Colors.error };
    case 'last_stand':
      return { text: 'LAST STAND!', color: Colors.error };
    case 'end':
      return { text: 'Debate Ended', color: Colors.text.muted };
    default:
      return { text: 'Waiting...', color: Colors.text.muted };
  }
}

function getTensionDotColor(tension: number): string {
  if (tension >= 80) return Colors.tension.critical;
  if (tension >= 60) return Colors.tension.heated;
  if (tension >= 30) return Colors.tension.engaged;
  return Colors.tension.calm;
}

export default function DebateHeader({
  topic,
  turn,
  phase,
  agents,
}: DebateHeaderProps) {
  const phaseLabel = getPhaseLabel(phase);
  const [topicExpanded, setTopicExpanded] = useState(false);

  return (
    <View style={styles.container}>
      {/* Top row: topic (expandable) + turn */}
      <View style={styles.topRow}>
        <Pressable
          style={styles.topicPressable}
          onPress={() => setTopicExpanded((prev) => !prev)}
          accessibilityLabel={topicExpanded ? 'Collapse topic' : 'Expand topic'}
        >
          <Text
            style={styles.topic}
            numberOfLines={topicExpanded ? undefined : 1}
          >
            {topic}
          </Text>
          {!topicExpanded && topic.length > 30 && (
            <Text style={styles.topicExpandHint}>...</Text>
          )}
        </Pressable>
        <View style={styles.turnBadge}>
          <Text style={styles.turn}>Turn {turn}</Text>
        </View>
      </View>

      {/* Phase indicator */}
      <Text style={[styles.phase, { color: phaseLabel.color }]}>
        {phaseLabel.text}
      </Text>

      {/* Agent status dots */}
      <View style={styles.agentDots}>
        {agents.map((agent) => (
          <View key={agent.id} style={styles.agentDotRow}>
            <View
              style={[
                styles.agentDot,
                { backgroundColor: getTensionDotColor(agent.tension) },
              ]}
            />
            <Text style={styles.agentDotLabel} numberOfLines={1}>
              {agent.name}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.background.secondary,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  topicPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: Spacing.sm,
  },
  topic: {
    flex: 1,
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.medium as '500',
    color: Colors.text.primary,
  },
  topicExpandHint: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.accent.primary,
    marginLeft: 2,
  },
  turnBadge: {
    backgroundColor: Colors.surface.elevated,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 8,
  },
  turn: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    fontWeight: Typography.fontWeight.semibold as '600',
  },
  phase: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold as '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: Spacing.xs,
  },
  agentDots: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  agentDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  agentDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  agentDotLabel: {
    fontSize: 10,
    color: Colors.text.muted,
  },
});
