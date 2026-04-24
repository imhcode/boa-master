// ============================================================
// BY ONE AYO — Typing Indicator Component
// Animated 3-dot indicator showing agent is generating response
// ============================================================

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';

type TypingIndicatorProps = {
  agentName: string;
};

const DOT_COUNT = 3;
const DOT_DELAY = 300; // ms between each dot animation start
const DOT_DURATION = 600; // ms for one bounce cycle

function Dot({ delay }: { delay: number }) {
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.parallel([
          Animated.timing(translateY, {
            toValue: -6,
            duration: DOT_DURATION / 2,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 1,
            duration: DOT_DURATION / 2,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(translateY, {
            toValue: 0,
            duration: DOT_DURATION / 2,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.3,
            duration: DOT_DURATION / 2,
            useNativeDriver: true,
          }),
        ]),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [delay, translateY, opacity]);

  return (
    <Animated.View
      style={[
        styles.dot,
        { transform: [{ translateY }], opacity },
      ]}
    />
  );
}

export default function TypingIndicator({ agentName }: TypingIndicatorProps) {
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        {Array.from({ length: DOT_COUNT }).map((_, i) => (
          <Dot key={i} delay={i * DOT_DELAY} />
        ))}
      </View>
      <Text style={styles.text}>{agentName} is thinking...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.text.muted,
  },
  text: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    fontStyle: 'italic',
  },
});
