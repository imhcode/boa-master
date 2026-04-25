// ============================================================
// BY ONE AYO -- Auth Layout
// Stack navigator for authentication flow (login, register, splash)
// ============================================================

import { Stack } from 'expo-router';

import Colors from '../../src/theme/colors';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background.primary },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="splash" />
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
    </Stack>
  );
}
