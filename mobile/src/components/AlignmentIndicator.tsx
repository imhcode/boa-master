// ============================================================
// BY ONE AYO — Alignment Indicator Component
// Small horizontal bar per agent: opponent (red) -> neutral (gray) -> ally (green)
// ============================================================

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';
import type { AgentMode } from '../types';

type AlignmentIndicatorProps = {
  agentName: string;
  alignment: number; // -100 to +100
  mode: AgentMode;
};

function getAlignmentColor(alignment: number): string {
  if (alignment > 40) return Colors.alignment.ally;
  if (alignment < -40) return Colors.alignment.opponent;
  return Colors.alignment.neutral;
}

function getModeEmoji(mode: AgentMode): string {
  switch (mode) {
    case 'ally': return '\uD83E\uDD1D';
    case 'opponent': return '\u2694\uFE0F';
    default: return '\u2014';
  }
}

export default function AlignmentIndicator({
  agentName,
  alignment,
  mode,
}: AlignmentIndicatorProps) {
  const fillAnim = useRef(new Animated.Value(50)).current;

  // alignment -100 to +100 -> fill 0% to 100%
  const fillPercent = ((alignment + 100) / 200) * 100;

  useEffect(() => {
    Animated.timing(fillAnim, {
      toValue: fillPercent,
      duration: 500,
      useNativeDriver: false,
    }).start();
  }, [fillPercent, fillAnim]);

  const color = getAlignmentColor(alignment);

  return (
    <View style={styles.container}>
      <Text style={styles.name} numberOfLines={1}>
        {agentName} {getModeEmoji(mode)}
      </Text>
      <View style={styles.track}>
        {/* Center line for neutral reference */}
        <View style={styles.centerLine} />
        <Animated.View
          style={[
            styles.fill,
            {
              width: fillAnim.interpolate({
                inputRange: [0, 100],
                outputRange: ['0%', '100%'],
              }),
              backgroundColor: color,
            },
          ]}
        />
      </View>
      <Text style={[styles.value, { color }]}>
        {alignment > 0 ? '+' : ''}{alignment}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 2,
  },
  name: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    width: 70,
  },
  track: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surface.elevated,
    overflow: 'hidden',
    position: 'relative',
  },
  centerLine: {
    position: 'absolute',
    left: '50%',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: Colors.border,
  },
  fill: {
    height: '100%',
    borderRadius: 2,
  },
  value: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semibold as '600',
    width: 36,
    textAlign: 'right',
  },
});
