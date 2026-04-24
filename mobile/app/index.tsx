// ============================================================
// BY ONE AYO -- Entry Screen
// Root index — shows splash briefly then redirects
// ============================================================

import { Redirect } from 'expo-router';

export default function IndexScreen() {
  // The splash is handled by expo's native splash screen config
  // This immediately redirects to the onboarding flow
  return <Redirect href="/(onboarding)" />;
}
