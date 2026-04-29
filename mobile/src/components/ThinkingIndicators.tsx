// ============================================================
// BY ONE AYO — ThinkingIndicators Component
// Shows typing indicators for agents currently thinking
// ============================================================

import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, StyleSheet } from 'react-native';
import { useRoomStore } from '../store/roomStore';

const ThinkingDot: React.FC<{ delay: number }> = ({ delay }) => {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 400,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [delay, opacity]);

  return <Animated.View style={[styles.dot, { opacity }]} />;
};

export default function ThinkingIndicators() {
  const thinkingAgents = useRoomStore((s) => s.thinkingAgents);

  if (thinkingAgents.length === 0) return null;

  return (
    <View style={styles.container}>
      {thinkingAgents.map((name) => (
        <View key={name} style={styles.indicator}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.dots}>
            <ThinkingDot delay={0} />
            <ThinkingDot delay={150} />
            <ThinkingDot delay={300} />
          </View>
          <Text style={styles.label}>is thinking...</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 6,
  },
  indicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontSize: 13,
    fontWeight: '600',
    color: '#9CA3AF',
    maxWidth: 120,
  },
  dots: {
    flexDirection: 'row',
    gap: 3,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#6B7280',
  },
  label: {
    fontSize: 12,
    color: '#6B7280',
  },
});
