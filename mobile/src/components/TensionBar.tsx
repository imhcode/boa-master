// ============================================================
// BY ONE AYO — Tension Bar Component
// Horizontal bar with color gradient based on tension 0-100
// ============================================================

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';

type TensionBarProps = {
  value: number; // 0-100
  agentName?: string;
};

function getTensionColor(value: number): string {
  if (value >= 80) return Colors.tension.critical;
  if (value >= 60) return Colors.tension.heated;
  if (value >= 30) return Colors.tension.engaged;
  return Colors.tension.calm;
}

export default function TensionBar({ value, agentName }: TensionBarProps) {
  const widthAnim = useRef(new Animated.Value(value)).current;

  useEffect(() => {
    Animated.timing(widthAnim, {
      toValue: value,
      duration: 500,
      useNativeDriver: false,
    }).start();
  }, [value, widthAnim]);

  const color = getTensionColor(value);

  return (
    <View style={styles.container}>
      {agentName && (
        <Text style={styles.label}>{agentName}</Text>
      )}
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.fill,
            {
              width: widthAnim.interpolate({
                inputRange: [0, 100],
                outputRange: ['0%', '100%'],
              }),
              backgroundColor: color,
            },
          ]}
        />
      </View>
      <Text style={[styles.value, { color }]}>
        {Math.round(value)}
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
    paddingVertical: Spacing.xs,
  },
  label: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    width: 60,
  },
  track: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surface.elevated,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
  value: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold as '700',
    width: 28,
    textAlign: 'right',
  },
});
