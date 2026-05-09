# Dark/Light Mode Switchable — Implementation Plan

> **Status:** NOT YET IMPLEMENTED
> **Created:** May 10, 2026
> **Priority:** Medium (UI polish)
> **Estimated effort:** ~8-12 tasks, ~2-3 jam kerja

---

## Current State Analysis

### Yang sudah ada (GOOD)
- `ThemeProvider.tsx` — React Context provider + `useTheme()` hook + AsyncStorage persistence
- `lightColors.ts` — Light mode palette (ColorsType compliant)
- `colors.ts` — Dark mode palette (ColorsType)
- `ThemeProvider` wrapped di `app/_layout.tsx`
- `uiStore.ts` punya `theme` + `toggleTheme()` (Zustand)

### Yang bermasalah (GAP)

| Issue | Detail |
|-------|--------|
| **Dual state tidak sync** | ThemeProvider (Context) dan uiStore (Zustand) masing-masing punya theme state sendiri, tidak terhubung |
| **40 file import static Colors** | `import Colors from '../theme/colors'` — hardcoded dark, TIDAK reaktif ke theme change |
| **Hanya 4 file pakai useTheme()** | ErrorBoundary, ErrorDisplay, NetworkStatus, _layout.tsx |
| **225+ hardcoded hex colors** | `#6c5ce7`, `#1E1E3F`, `#A29BFE`, dll tersebar di 30+ file |
| **71 hardcoded rgba()** | opacity values di component files |
| **Stitch theme dark-only** | `stitch.ts` tidak punya light variant |
| **Tidak ada UI toggle** | Profile screen tidak punya tombol dark/light |
| **Tidak ada system detection** | `useColorScheme()` / Appearance API belum dipakai |
| **SVG icon colors hardcoded** | ActionIcons.tsx, BrainstormIcons.tsx pass default color, tidak react ke theme |

---

## Implementation Plan

### Task 1: Sync ThemeProvider + uiStore
**File:** `src/theme/ThemeProvider.tsx`, `src/store/uiStore.ts`
- Hapus `theme` state dari `uiStore` — ThemeProvider jadi single source of truth
- uiStore `toggleTheme()` jadi wrapper yang call ThemeProvider via context
- Atau: buat `ThemeContextBridge` yang sync kedua state

### Task 2: Buat `useColors()` hook yang backward-compatible
**File:** `src/theme/useColors.ts` (NEW)
- Hook sederhana: `const useColors = () => useTheme().colors`
- Fungsi: semua 40 file tinggal ganti `import Colors` jadi `const Colors = useColors()`
- Tidak perlu refactor prop drilling, cukup swap import

### Task 3: Migrasi file batch 1 — Core Components (15 file)
**File:** Semua di `src/components/`
- Ganti `import Colors from '../theme/colors'` → `const Colors = useColors()` di:
  - ActionButtons.v2.tsx, AgentCardStrip.tsx, AgentCard.tsx
  - ChatMessage.tsx, HeartRateDisplay.tsx, TypingIndicator.tsx
  - DebateHeader.tsx, TensionBar.tsx, AlignmentIndicator.tsx
  - MarkdownText.tsx, ErrorDisplay.tsx, NetworkStatus.tsx
  - LastStandAnimation.tsx, ClashAnimation.tsx, AutoAttackAnimation.tsx
- Ganti hardcoded hex di dalam komponen ke `Colors.xxx`

### Task 4: Migrasi file batch 2 — Screens (15 file)
**File:** Semua di `app/(main)/`
- Ganti static Colors import ke `useColors()` di:
  - debate/[id].tsx, brainstorm/[id].tsx, brainstorm-setup.tsx
  - brainstorm-input.tsx, brainstorm-result.tsx
  - persona-select.tsx, debate_new.tsx
  - (tabs)/debate.tsx, (tabs)/profile.tsx, (tabs)/home.tsx
  - onboarding screens (3-4 file)
- Replace hardcoded hex (#6c5ce7, #f0f0f5, dll) ke theme tokens

### Task 5: Migrasi file batch 3 — Stores + Utils + SVG Icons (10 file)
**File:** `src/store/`, `src/utils/`, `src/components/icons/`
- Icons: ActionIcons.tsx, BrainstormIcons.tsx — default color ambil dari theme
- Stores: semua Zustand store yang referensi Colors
- Utils: api.ts, helpers.ts jika ada color reference

### Task 6: Buat Stitch Light Theme
**File:** `src/theme/lightStitch.ts` (NEW)
- Light variant untuk Stitch palette
- Background putih/abu, text gelap, glass effect disesuaikan
- Update ThemeProvider untuk inject Stitch based on theme

### Task 7: Tambah UI Toggle di Profile Screen
**File:** `app/(main)/(tabs)/profile.tsx`
- Tambah section "Appearance" dengan toggle Dark/Light/System
- Pakai `useTheme().toggleTheme`
- Opsi: Dark / Light / System (follow device)
- Visual: toggle switch + preview mini

### Task 8: System Theme Detection
**File:** `src/theme/ThemeProvider.tsx`
- Tambah `Appearance.getColorScheme()` untuk detect device preference
- Tambah opsi "System" di ThemeProvider (auto-follow device)
- Listen `Appearance.addChangeListener` untuk real-time update
- 3 mode: 'dark' | 'light' | 'system'

### Task 9: StatusBar & Navigation Bar Adaptation
**File:** `app/_layout.tsx`, `app/(main)/_layout.tsx`
- StatusBar style: dark → light-content, light → dark-content
- Navigation bar color mengikuti theme
- Transition animation saat switch theme

### Task 10: Audit & Cleanup
- Cek semua file tidak ada sisa hardcoded dark-mode-only colors
- Pastikan SVG icons react ke theme
- Pastikan tidak ada visual regression
- Hapus `uiStore.theme` duplikat kalau Task 1 selesai
- tsc --noEmit clean

---

## Dependency Order

```
Task 1 (sync state)
  └─> Task 2 (useColors hook)
       ├─> Task 3 (batch 1: components)
       ├─> Task 4 (batch 2: screens)
       ├─> Task 5 (batch 3: stores/utils/icons)
       ├─> Task 6 (Stitch light)
       ├─> Task 7 (UI toggle)
       └─> Task 8 (system detection)
             └─> Task 9 (StatusBar)
                  └─> Task 10 (audit)
```

---

## Risk Notes

- **225+ hardcoded colors** — Task 3-5 paling besar, butuh teliti
- **Animation files** (LastStand, Clash, AutoAttack) mungkin perlu special handling karena efek visual dark-specific
- **Stitch theme** terpisah dari Colors system — perlu keputusan: migrate ke Colors atau buat dual system
- **Brainstorm screen** punya banyak inline styles dengan hex — paling banyak kerjaan
- **Expo Web** — pastikan CSS variables atau styling juga berfungsi di web

---

## Quick Win Alternative (Minimal MVP)

Kalau mau hasil cepat tanpa migrasi full:
1. Task 7: UI toggle saja di profile
2. Task 1: Sync state
3. Task 8: System detection
4. Baru Task 2-5 bertahap

Toggle bisa jalan, tapi hanya 4 file yang sudah theme-aware akan berubah warna. File lain tetap dark.
