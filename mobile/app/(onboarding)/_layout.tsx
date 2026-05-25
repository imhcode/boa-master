// ============================================================
// BY ONE AYO -- Onboarding Layout
// Stack navigator for onboarding flow
// ============================================================

import { Stack } from 'expo-router';

import Stitch from '../../src/theme/stitch';

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Stitch.bg.base },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="first-debate" />
    </Stack>
  );
}
