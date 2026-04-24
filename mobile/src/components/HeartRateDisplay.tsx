// ============================================================
// BY ONE AYO — Heart Rate Display Component
// Simulated heart rate with color states and pulse animation
// ============================================================

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import Colors from '../theme/colors';
import Typography from '../theme/typography';
import type { HRState } from '../types';

type HeartRateDisplayProps = {
  hr: number; // 70-140
  hrState: HRState;
};

function getHRColor(state: HRState): string {
  switch (state) {
    case 'high': return Colors.hr.high;
    case 'engaged': return Colors.hr.engaged;
    default: return Colors.hr.normal;
  }
}

export default function HeartRateDisplay({ hr, hrState }: HeartRateDisplayProps) {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const isPulsing = hrState === 'high';

  useEffect(() => {
    if (isPulsing) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.3,
            duration: 400,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isPulsing, pulseAnim]);

  const color = getHRColor(hrState);

  return (
    <View style={styles.container}>
      <Animated.Text
        style={[
          styles.heart,
          { color, transform: [{ scale: pulseAnim }] },
        ]}
      >
        {'\uD83D\uDC93'}
      </Animated.Text>
      <Text style={[styles.value, { color }]}>
        {hr} BPM
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heart: {
    fontSize: 16,
  },
  value: {
    fontSize: 12,
    fontWeight: Typography.fontWeight.bold as '700',
  },
});
