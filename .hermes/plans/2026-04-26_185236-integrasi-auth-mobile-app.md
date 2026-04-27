# Integrasi Auth Server ke Mobile App — Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Menyatukan auth system yang sudah jadi di server (14 endpoint) dengan mobile app, termasuk Google Sign-In, flow lengkap register→verify→login, socket auth, dan routing yang benar.

**Architecture:** Mobile app sudah punya UI skeleton (login, register, verify-pin, profile). Yang kurang: (1) socket.ts pakai `expo-secure-store` (belum diinstall), (2) Google Sign-In belum ter-wire, (3) routing splash→onboarding→auth→main tidak konsisten, (4) profile gabungkan data authStore + userStore, (5) `app.json` perlu env config untuk API URL.

**Tech Stack:** Expo Router v6, React Native 0.81, Socket.IO Client, Zustand, `@react-native-google-signin/google-signin` (web-compatible via expo)

---

## Current State Summary

### Server (DONE)
- 14 auth endpoint aktif di port 3000
- Google OAuth Client ID terkonfigurasi
- SMTP Mailtrap aktif (PIN email terkirim)

### Mobile (PARTIAL)
- `authStore.ts` — Zustand + AsyncStorage, `hydrate()`, `setAuth()`, `logout()`
- `login.tsx` — Email/password OK, Google placeholder ("not configured yet"), Guest OK
- `register.tsx` — Form OK, navigate ke verify-pin
- `verify-pin.tsx` — 6-digit input, auto-submit, resend timer
- `profile.tsx` — Data dari authStore + userStore (duplikat), Link Account placeholder
- `socket.ts` — Pakai `expo-secure-store` (BELUM DIINSTALL)
- `api.ts` — Fetch wrapper, token dari AsyncStorage
- `app/index.tsx` — hydrate → redirect auth/main
- `app/(onboarding)/index.tsx` — 3-page swipe → redirect ke `/(auth)/login`

### Issues Found
1. **splash.tsx** navigasi ke `/(onboarding)` tapi **app/index.tsx** juga punya hydrate logic → **race condition / double navigation**
2. **socket.ts** line 209: `require('expo-secure-store')` — package tidak ada di `package.json`
3. **profile.tsx** gabungkan `useUserStore` (local state) + `useAuthStore` (server state) → XP/debates bisa tidak sync
4. **onboarding skip** → `router.replace('/login')` (salah path, seharusnya `/(auth)/login`)
5. **register.tsx** password validation client-side: `min 6` tapi server: `min 8` → mismatch
6. **verify-pin.tsx** resend PIN: kirim ulang ke `/auth/register` (bukan `/auth/resend-pin`)
7. **Google Sign-In**: tidak ada library di dependencies
8. **`EXPO_PUBLIC_API_URL`** belum dikonfigurasi di `app.json`

---

## Task List

### Task 1: Fix Routing — Splash → Onboarding → Auth → Main

**Objective:** Eliminasi double navigation dan pastikan flow linear: splash → (onboarding if first time) → auth → main

**Files:**
- Modify: `mobile/app/(auth)/splash.tsx`
- Modify: `mobile/app/index.tsx`
- Modify: `mobile/app/(onboarding)/index.tsx`

**Step 1: Simplify `app/index.tsx`**
- Hapus animasi/splash logic (sudah ada di splash.tsx)
- Jadikan pure redirect: hydrate token → cek auth → redirect ke main atau auth
- Jangan render apapun (return null saat redirect)

**Step 2: Fix `splash.tsx`**
- Setelah 1.5s animasi, cek `AsyncStorage` ada token?
  - Ada → `router.replace('/(main)/debate')`
  - Tidak ada → `router.replace('/(onboarding)')`

**Step 3: Fix onboarding skip button**
- `router.replace('/login')` → `router.replace('/(auth)/login')`

**Step 4: Verify**
- Run: `cd mobile && npx tsc --noEmit`
- Manual test: buka app → splash 1.5s → onboarding → login (no token), atau langsung main (ada token)

---

### Task 2: Install Dependencies & Configure Environment

**Objective:** Install semua package yang diperlukan dan set env vars

**Files:**
- Modify: `mobile/package.json` (via npm install)
- Create: `mobile/app.json` (atau update existing `app.config.js`)

**Step 1: Install packages**
```bash
cd "/home/fiqi/PROJECTS SM/by-one-ayo/mobile"
npx expo install @react-native-google-signin/google-signin expo-secure-store
```

**Step 2: Configure EXPO_PUBLIC_API_URL**
- Tambah di `app.json` atau `app.config.js`:
  ```json
  {
    "extra": {
      "apiUrl": "http://localhost:3000",
      "googleWebClientId": "YOUR_GOOGLE_WEB_CLIENT_ID"
    }
  }
  ```
- Ini membuat `process.env.EXPO_PUBLIC_API_URL` tersedia

**Step 3: Verify**
- `npx tsc --noEmit` — no new errors
- `grep EXPO_PUBLIC mobile/app.json` — confirm vars exist

---

### Task 3: Fix socket.ts — Ganti expo-secure-store dengan AsyncStorage

**Objective:** Socket manager pakai AsyncStorage (sudah terinstall) bukan expo-secure-store (belum ada)

**Files:**
- Modify: `mobile/src/utils/socket.ts`

**Step 1: Replace getToken method**
```typescript
private async getToken(): Promise<string | undefined> {
  try {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    return await AsyncStorage.getItem('auth_token');
  } catch {
    return undefined;
  }
}
```

**Step 2: Verify**
- `npx tsc --noEmit` — no errors

---

### Task 4: Wire Google Sign-In di login.tsx

**Objective:** Implementasi real Google Sign-In yang mengirim idToken ke server

**Files:**
- Modify: `mobile/app/(auth)/login.tsx`

**Step 1: Implementasi handleGoogleLogin**
```typescript
import { GoogleSignin } from '@react-native-google-signin/google-signin';

// Di dalam component atau di top-level:
// GoogleSignin.configure({
//   webClientId: Constants.expoConfig?.extra?.googleWebClientId,
// });

const handleGoogleLogin = async () => {
  setGoogleLoading(true);
  setError('');

  try {
    await GoogleSignin.hasPlayServices();
    const { idToken } = await GoogleSignin.signIn();

    if (!idToken) {
      setError('Google Sign-In failed: no token received');
      return;
    }

    const { data } = await apiClient.post<{
      token: string;
      role: 'user';
      user: { id: string; display_name: string; email: string | null; avatar_url: string | null; is_verified: boolean };
    }>('/auth/google', { idToken }, { skipAuth: true });

    const profile: UserProfile = {
      id: data.user.id,
      displayName: data.user.display_name,
      email: data.user.email,
      avatarUrl: data.user.avatar_url,
      role: 'user',
      isGuest: false,
      isVerified: data.user.is_verified,
      isPremium: false,
      xp: 0,
      level: 1,
      debatesCount: 0,
    };

    await setAuth(data.token, profile);
    router.replace('/(main)/debate');
  } catch (err: unknown) {
    // GoogleSignin.signIn throws error if user cancels
    if (err instanceof Error && err.message.includes('SIGN_IN_CANCELLED')) {
      return; // Silent cancel
    }
    const message = err instanceof Error ? err.message : 'Google login failed';
    setError(message);
  } finally {
    setGoogleLoading(false);
  }
};
```

**Step 2: GoogleSignin.configure di useEffect**
```typescript
useEffect(() => {
  GoogleSignin.configure({
    webClientId: 'YOUR_GOOGLE_WEB_CLIENT_ID',
  });
}, []);
```

**Step 3: Verify**
- `npx tsc --noEmit`
- Manual test: tap Google Sign-In → (di device real) muncul Google account picker

---

### Task 5: Fix register.tsx — Password Validation Sync

**Objective:** Client-side validation match server (min 8 chars)

**Files:**
- Modify: `mobile/app/(auth)/register.tsx`

**Step 1: Update password validation**
```
password.length < 6  →  password.length < 8
```
Dan update placeholder text:
```
"Min. 6 characters"  →  "Min. 8 characters"
```

**Step 2: Verify**
- `npx tsc --noEmit`

---

### Task 6: Fix verify-pin.tsx — Resend PIN Endpoint

**Objective:** Pakai `/auth/resend-pin` bukan `/auth/register` untuk resend

**Files:**
- Modify: `mobile/app/(auth)/verify-pin.tsx`

**Step 1: Fix handleResend**
```typescript
// Sebelum:
await apiClient.post('/auth/register', {
  email: email || '',
  password: 'placeholder',
  displayName: '',
}, { skipAuth: true });

// Sesudah:
await apiClient.post('/auth/resend-pin', {
  email: email || '',
}, { skipAuth: true });
```

**Step 2: Verify**
- `npx tsc --noEmit`
- Test: register → tunggu timer → resend → cek server log

---

### Task 7: Unify Profile Data — authStore sebagai Source of Truth

**Objective:** Profile screen pakai authStore sebagai source of truth untuk user data, userStore hanya untuk runtime state (HR, achievements lokal)

**Files:**
- Modify: `mobile/app/(main)/profile.tsx`

**Step 1: Remove useUserStore imports yang duplikat**
- Hapus: `import { useUserStore } from '../../src/store/userStore';`
- Hapus: `const { xp, totalDebates, achievements, userState } = useUserStore();`
- Ganti semua referensi `xp` → `user?.xp ?? 0`
- Ganti `totalDebates` → `user?.debatesCount ?? 0`
- Hapus `achievements` dari userStore (belum ada backend endpoint, bisa dummy array untuk sekarang)
- `isPremium` → `user?.isPremium ?? false`

**Step 2: Update stats section**
```typescript
const xp = user?.xp ?? 0;
const totalDebates = user?.debatesCount ?? 0;
const isPremium = user?.isPremium ?? false;
const achievements: string[] = []; // TODO: fetch from server
```

**Step 3: Update Link Account button**
- Guest: navigate ke screen link-account (bisa jadi login screen dengan mode "link")
- Untuk sekarang: tetap navigate ke `/(auth)/login` dengan query param `?mode=link`
- Login screen detect `mode=link` dan ubah behavior: setelah success, kembali ke profile

**Step 4: Verify**
- `npx tsc --noEmit`
- Manual test: login → profile → cek stats dari server data

---

### Task 8: Update app.json/app.config.js dengan Extra Config

**Objective:** Pastikan `EXPO_PUBLIC_*` env vars accessible

**Files:**
- Modify atau Create: `mobile/app.json` / `mobile/app.config.js`

**Step 1: Cek existing config**
```bash
ls mobile/app.json mobile/app.config.js mobile/app.config.ts 2>/dev/null
```

**Step 2: Tambah extra field**
Jika `app.json`:
```json
{
  "expo": {
    "extra": {
      "apiUrl": "http://localhost:3000",
      "googleWebClientId": "YOUR_GOOGLE_WEB_CLIENT_ID"
    }
  }
}
```

Jika `app.config.js`/`app.config.ts`:
```js
module.exports = {
  expo: {
    extra: {
      apiUrl: process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000',
      googleWebClientId: 'YOUR_GOOGLE_WEB_CLIENT_ID',
    },
  },
};
```

**Step 3: Update api.ts dan socket.ts**
- `api.ts` line 6: `process.env.EXPO_PUBLIC_API_URL` — pastikan konsisten dengan config key
- `socket.ts` line 8: sama

**Step 4: Verify**
- `npx expo start --clear` → cek console log untuk env vars

---

### Task 9: E2E Flow Test

**Objective:** Test semua auth flow end-to-end

**Step 1: Guest flow**
- Buka app → splash → onboarding → login
- Tap "Continue as Guest" → masuk main/debate
- Cek profile → guest badge, Link Account button

**Step 2: Register flow**
- Tap "Create one" → register form
- Isi name, email, password (8+ chars)
- Submit → redirect ke verify-pin
- Cek Mailtrap inbox → ambil PIN
- Masukkan PIN → verified → masuk main

**Step 3: Login flow**
- Logout → login screen
- Email + password → masuk main

**Step 4: Google Sign-In** (perlu device real atau emulator dengan Google Play Services)
- Tap "Sign in with Google"
- Pilih account → masuk main

**Step 5: Socket auth**
- Login → masuk debate → cek console "[Socket] Connected"
- Socket harus kirim token di handshake

**Step 6: Persist session**
- Close app → buka lagi → langsung masuk main (no re-login)

---

## Execution Order

| Order | Task | Est. Time | Risk |
|-------|------|-----------|------|
| 1 | Task 2: Install deps + env config | 3 min | Low |
| 2 | Task 3: Fix socket.ts | 1 min | Low |
| 3 | Task 1: Fix routing | 5 min | Medium (navigation logic) |
| 4 | Task 5: Fix password validation | 1 min | Low |
| 5 | Task 6: Fix resend PIN | 1 min | Low |
| 6 | Task 7: Unify profile data | 5 min | Low |
| 7 | Task 4: Wire Google Sign-In | 5 min | Medium (needs device test) |
| 8 | Task 8: Update app config | 2 min | Low |
| 9 | Task 9: E2E test | 5 min | Medium |

Total estimated: ~28 minutes

---

## Risks & Open Questions

1. **Google Sign-In di Expo Go**: `@react-native-google-signin/google-signin` butuh native build, tidak bisa di Expo Go. Perlu development build (`npx expo run:android` / `npx expo run:ios`) atau pakai web alternative.
   - **Alternative**: `expo-auth-session` + `expo-web-browser` untuk web-based Google OAuth (bisa di Expo Go)
   - **Decision needed**: Pakai native Google Sign-In (butuh dev build) atau web-based (bisa di Expo Go)?

2. **Onboarding persistence**: Setelah user selesai onboarding, jangan tampilkan lagi. Perlu flag di AsyncStorage (`onboarding_completed`).

3. **Rate limiting client-side**: Free user 5 debate/hari — perlu implementasi di client (cek dari server response atau hit endpoint khusus).
