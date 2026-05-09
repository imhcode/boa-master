// ============================================================
// BY ONE AYO — Action Buttons V2
// Redesigned action buttons with vector SVG icons
// Replaces emoji-based buttons with cleaner, scalable icons
//
// FILE BARU — backup di ActionButtons.tsx.bak
// ============================================================

import { Pressable, StyleSheet, Text, View } from 'react-native';

import ActionIcon from './icons/ActionIcons';
import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';
import type { UserAction } from '../types';

type ActionButtonsProps = {
  enabled: boolean;
  onAction: (action: UserAction) => void;
};

const ACTIONS: { key: UserAction; label: string; color: string }[] = [
  { key: 'counter', label: 'Counter', color: Colors.action.counter },
  // { key: 'defend', label: 'Defend', color: Colors.action.defend },
  { key: 'calm', label: 'Calm', color: Colors.action.calm },
  { key: 'walk_out', label: 'Walk Out', color: Colors.action.walk_out },
];

export default function ActionButtonsV2({ enabled, onAction }: ActionButtonsProps) {
  return (
    <View style={styles.row}>
      {ACTIONS.map((action) => {
        const iconColor = enabled ? action.color : Colors.text.muted;

        return (
          <Pressable
            key={action.key}
            style={({ pressed }) => [
              styles.button,
              {
                backgroundColor: enabled
                  ? action.color + (pressed ? '25' : '12')
                  : Colors.surface.default,
                borderColor: enabled ? action.color + '40' : Colors.border,
                opacity: enabled ? 1 : 0.4,
                transform: [{ scale: pressed && enabled ? 0.95 : 1 }],
              },
            ]}
            onPress={() => onAction(action.key)}
            disabled={!enabled}
            accessibilityRole="button"
            accessibilityLabel={`${action.label} action`}
            accessibilityState={{ disabled: !enabled }}
          >
            <ActionIcon action={action.key} size={20} color={iconColor} />
            <Text
              style={[styles.label, { color: enabled ? action.color : Colors.text.muted }]}
            >
              {action.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    paddingBottom: Spacing.xs
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm + 2,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  label: {
    fontSize: Typography.fontSize.xs,
    fontWeight: Typography.fontWeight.bold as '700',
    textTransform: 'uppercase' as const,
    letterSpacing: 1,
  },
});
