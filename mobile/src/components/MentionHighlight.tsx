// ============================================================
// BY ONE AYO — MentionHighlight Component
// Renders @mentions in chat messages with highlighted styling
// ============================================================

import React from 'react';
import { Text, StyleSheet } from 'react-native';

interface MentionHighlightProps {
  content?: string;
  style?: object;
  onMentionPress?: (agentName: string) => void;
  agentColors?: Record<string, string>;
}

export default function MentionHighlight({
  content,
  style,
  onMentionPress,
  agentColors,
}: MentionHighlightProps) {
  // Guard: render nothing if content is not available yet (streaming initial state)
  if (!content) {
    return null;
  }

  // Parse @mentions from message text
  const parts = content.split(/(@\w[\w\s]*\w|\@\w)/g);

  return (
    <Text style={[styles.base, style]}>
      {parts.map((part, index) => {
        if (part.startsWith('@')) {
          const agentName = part.slice(1);
          const mentionColor = agentColors?.[agentName] ?? '#60A5FA';

          return (
            <Text
              key={index}
              style={[styles.mention, { color: mentionColor }]}
              onPress={() => onMentionPress?.(agentName)}
            >
              {part}
            </Text>
          );
        }

        // Parse [reply_to: agent_name]
        if (part.startsWith('[reply_to:') && part.endsWith(']')) {
          const agentName = part.slice(10, -1).trim();
          const replyColor = agentColors?.[agentName] ?? '#A78BFA';

          return (
            <Text key={index} style={[styles.replyTo, { color: replyColor }]}>
              ↩️ {agentName}
            </Text>
          );
        }

        return <Text key={index}>{part}</Text>;
      })}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    fontSize: 15,
    lineHeight: 22,
  },
  mention: {
    fontWeight: '700',
  },
  replyTo: {
    fontWeight: '600',
    fontStyle: 'italic',
    fontSize: 13,
  },
});
