// ============================================================
// BY ONE AYO — Auth Layout
// Stack navigator for authentication screens
// ============================================================

import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="splash" />
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
      <Stack.Screen name="verify-pin" />
    </Stack>
  );
}
