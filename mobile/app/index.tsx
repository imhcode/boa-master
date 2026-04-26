// ============================================================
// BY ONE AYO -- Entry Screen
// Root index — always redirects to splash screen
// Flow: splash → (onboarding | auth | main)
// ============================================================

import { useEffect } from 'react';
import { router, Stack } from 'expo-router';

export default function IndexScreen() {
  useEffect(() => {
    // Small delay to ensure layout is mounted
    const timer = setTimeout(() => {
      router.replace('/(auth)/splash');
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Stack.Screen options={{ headerShown: false }} />
  );
}
