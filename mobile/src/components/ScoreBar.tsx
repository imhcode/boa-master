// ============================================================
// BY ONE AYO — Score Bar Component
// Horizontal progress bar with label, value, max, and color
// ============================================================

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';

type ScoreBarProps = {
  label: string;
  value: number;
  max: number;
};

function getBarColor(percentage: number): string {
  if (percentage >= 0.75) return Colors.success;
  if (percentage >= 0.5) return Colors.warning;
  return Colors.error;
}

export default function ScoreBar({ label, value, max }: ScoreBarProps) {
  const widthAnim = useRef(new Animated.Value(0)).current;

  const percentage = Math.min(value / max, 1);
  const color = getBarColor(percentage);

  useEffect(() => {
    Animated.timing(widthAnim, {
      toValue: percentage,
      duration: 800,
      useNativeDriver: false,
      delay: 200,
    }).start();
  }, [percentage, widthAnim]);

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        <Text style={[styles.value, { color }]}>
          {value}/{max}
        </Text>
      </View>
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.fill,
            {
              width: widthAnim.interpolate({
                inputRange: [0, 1],
                outputRange: ['0%', '100%'],
              }),
              backgroundColor: color,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.sm,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  label: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.secondary,
    fontWeight: Typography.fontWeight.medium as '500',
  },
  value: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.bold as '700',
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.surface.elevated,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
});
