# Plan: EAS Build Preview Android

## Goal
Build APK preview dari mobile app BY ONE AYO via `npx eas build preview --platform android`, pastikan semua environment variables terbaca dengan benar.

## Current Context
- **Expo SDK:** 54 (React Native 0.81.5)
- **EAS CLI:** 16.25.0 (ada newer 18.9.1, optional upgrade)
- **EAS project ID:** `b8958342-01b5-4424-9c92-c897c1e265f3` (sudah di `app.json`)
- **eas.json:** Sudah ada dengan profile `preview` lengkap + env vars
- **Build type:** APK (`buildType: "apk"`) — untuk distribusi internal
- **New Architecture:** Enabled (`newArchEnabled: true`)

## Bug: Inkonsistensi Environment Variable Names

Ada **2 nama berbeda** untuk env var API URL di codebase:

| File | Env Var Name |
|---|---|
| `eas.json` (line 14) | `EXPO_PUBLIC_API_URL` |
| `.env` (line 1) | `EXPO_PUBLIC_API_URL` |
| `src/utils/api.ts` (line 6) | `EXPO_PUBLIC_API_URL` |
| `src/utils/socket.ts` (line 8) | `EXPO_PUBLIC_SOCKET_URL` |
| `src/utils/constants.ts` (line 8) | **`EXPO_PUBLIC_API_BASE_URL`** ⚠️ |

### Problem
- `constants.ts` membaca `EXPO_PUBLIC_API_BASE_URL` → **tidak ada** di eas.json
- Result: `API_BASE_URL` di constants.ts akan fallback ke `http://localhost:3000` di build
- File lain (`api.ts`, `socket.ts`) pakai nama yang benar (`EXPO_PUBLIC_API_URL`)

## Step-by-Step Plan

### Step 1: Fix env var inkonsistensi di `constants.ts`
- **File:** `mobile/src/utils/constants.ts` line 8
- **Change:** `EXPO_PUBLIC_API_BASE_URL` → `EXPO_PUBLIC_API_URL`
- **Verification:** grep seluruh `src/` pastikan tidak ada referensi `API_BASE_URL` yang salah

### Step 2: (Optional) Upgrade EAS CLI
- Current: 16.25.0, Latest: 18.9.1
- `eas.json` specifies `>= 16.25.0` jadi versi saat ini sudah OK
- Skip kalau tidak mau, tapi versi baru punya fix dan fitur lebih banyak

### Step 3: Audit env var usage sebelum build
Pastikan setiap `process.env.EXPO_PUBLIC_*` di codebase punya matching entry di `eas.json` preview profile:

| Env Var | `eas.json` | `src/` usage |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | ✅ | `api.ts`, `constants.ts` (setelah fix) |
| `EXPO_PUBLIC_SOCKET_URL` | ✅ | `socket.ts`, `useDebateSocket.ts`, `useBrainstormSocket.ts`, `useResilientSocket.ts` |
| `EXPO_PUBLIC_WS_URL` | ✅ | `constants.ts`, `debate/[id].tsx`, `brainstorm/[id].tsx` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | ✅ | `login.tsx` |

### Step 4: Run EAS build
```bash
cd "/home/fiqi/PROJECTS SM/by-one-ayo/mobile"
npx eas build preview --platform android
```

- Profile `preview` sudah di-config: `distribution: "internal"`, `buildType: "apk"`
- Env vars sudah di-set di `eas.json` → akan di-inject saat build
- Build berjalan di cloud EAS, bukan lokal

### Step 5: Verify build result
- Download APK dari link EAS
- Install di device Android
- Test: app bisa connect ke `localhost:3000` (bukan localhost)
- Test: brainstorm start endpoint tidak error

## Files to Change
1. **`mobile/src/utils/constants.ts`** — fix env var name (line 8)

## Risks
| Risk | Mitigasi |
|---|---|
| EAS CLI 16.x deprecated | `eas.json` sudah pin `>= 16.25.0`, build masih support |
| New Arch (`newArchEnabled: true`) compatibility | Expo 54 + RN 0.81.5 sudah stable untuk new arch |
| Cloudflare tunnel down saat build test | Tidak terkait build, environment runtime |

## Open Questions
- Mau upgrade EAS CLI ke 18.x dulu atau langsung build dengan 16.x?
