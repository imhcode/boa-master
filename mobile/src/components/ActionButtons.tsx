// ============================================================
// BY ONE AYO — Action Buttons Component
// 4 action buttons: Counter, Defend, Calm, Walk Out
// ============================================================

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';
import type { UserAction } from '../types';

type ActionButtonsProps = {
  enabled: boolean;
  onAction: (action: UserAction) => void;
};

const ACTIONS: { key: UserAction; icon: keyof typeof Ionicons.glyphMap; label: string; color: string }[] = [
  { key: 'counter', icon: 'flash-outline', label: 'Counter', color: Colors.action.counter },
  { key: 'defend', icon: 'shield-outline', label: 'Defend', color: Colors.action.defend },
  { key: 'calm', icon: 'leaf-outline', label: 'Calm', color: Colors.action.calm },
  { key: 'walk_out', icon: 'exit-outline', label: 'Walk Out', color: Colors.action.walk_out },
];

export default function ActionButtons({ enabled, onAction }: ActionButtonsProps) {
  return (
    <View style={styles.row}>
      {ACTIONS.map((action) => (
        <Pressable
          key={action.key}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: enabled
                ? action.color + (pressed ? '40' : '20')
                : Colors.surface.default,
              borderColor: enabled ? action.color + '50' : Colors.border,
              opacity: enabled ? 1 : 0.4,
            },
          ]}
          onPress={() => onAction(action.key)}
          disabled={!enabled}
          accessibilityRole="button"
          accessibilityLabel={`${action.label} action`}
          accessibilityState={{ disabled: !enabled }}
        >
          <Ionicons name={action.icon} size={18} color={enabled ? action.color : Colors.text.muted} />
          <Text
            style={[styles.label, { color: enabled ? action.color : Colors.text.muted }]}
          >
            {action.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: 12,
    borderWidth: 1,
  },
  label: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.semibold as '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
});
