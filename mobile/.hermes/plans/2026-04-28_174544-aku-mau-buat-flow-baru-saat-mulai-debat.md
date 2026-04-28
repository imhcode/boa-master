# Plan: New Debate Start Flow — Idea Input First

## Goal

Ubah flow mulai debat agar user mengisi ide/ideanya **terlebih dahulu**, baru kemudian memilih persona. Tujuannya UX lebih natural: user tau dulu apa yang mau dibahas, lalu pilih lawan debat yang sesuai.

## Current Flow

```
Debate tab (home)
  → tap "Start Debate"
  → /persona-select (pilih persona + input ide di satu screen)
  → POST /debate/start { idea, agents }
  → /debate/[id]
```

**Masalah UX sekarang:**
- Di `/persona-select`, user disuruh pilih persona DULU baru isi ide di field kecil
- User belum tau mau bahas apa tapi udah disuruh pilih lawan
- Topic input kecil dan nyangkut di antara search bar dan filter tabs — tidak prominent

## Proposed New Flow

```
Debate tab (home)
  → tap "Start Debate"
  → /idea-input (screen BARU — focus ke input ide saja)
  → /persona-select (persona grid, ide sudah terkirim via params)
  → POST /debate/start { idea, agents }
  → /debate/[id]
```

### Screen 1: `/idea-input` (BARU)
- Full-screen input untuk ide
- Judul: "What's your idea?"
- Subtitle: "Present your idea and we'll find the right opponents"
- Large multiline TextInput (autoFocus)
- Optional: suggestion chips (inspirasi cepat) — bisa skip MVP
- Tombol: "Choose Opponents →"
- Validasi: wajib isi minimal 1 karakter, trim whitespace
- Pass ide ke persona-select via route params: `router.push({ pathname: '/(main)/persona-select', params: { idea: ideaText } })`

### Screen 2: `/persona-select` (MODIFIKASI)
- Terima `idea` dari route params
- Tampilkan ide yang sudah diisi di atas (read-only preview card)
- Hapus topic input field dari persona-select
- Tetap: search, filter tabs, persona grid, start button
- Start button tetap POST `/debate/start` dengan idea dari params

### Screen 3: Debate tab home (MODIFIKASI)
- Ubah navigasi "Start Debate" → arahkan ke `/idea-input` (bukan langsung persona-select)

## Files to Change

| File | Action | Description |
|------|--------|-------------|
| `app/(main)/idea-input.tsx` | **CREATE** | Screen baru untuk input ide |
| `app/(main)/persona-select.tsx` | MODIFY | Hapus topic input, terima idea dari params, tampilkan preview |
| `app/(main)/debate.tsx` | MODIFY | Ubah router.push dari persona-select ke idea-input |
| `app/(main)/_layout.tsx` | MODIFY | Tambahkan tab screen untuk idea-input (hidden tab bar) |

## Detailed Changes

### 1. `app/(main)/idea-input.tsx` — CREATE

```typescript
// Struktur:
// - Header: "← Back" + judul
// - Hero text: "What's your idea?" + subtitle
// - Large multiline TextInput (minHeight 160px, autoFocus)
// - Suggestion chips row (optional MVP, skip if time-constrained)
// - Bottom button: "Choose Opponents →" (disabled jika kosong)
// - On press: router.push({
//     pathname: '/(main)/persona-select',
//     params: { idea: encodeURIComponent(idea) }
//   })
```

State:
- `idea: string` — controlled text input
- `isFocused: boolean` — untuk border highlight

Validasi:
- Trim whitespace, minimal 1 karakter setelah trim
- Max 500 karakter (debate topic reasonable limit)

### 2. `app/(main)/persona-select.tsx` — MODIFY

Hapus:
- `topic` state variable
- `topicInput` TextInput block (lines 157-169)
- `topicContainer` styles

Tambah:
- `idea` dari route params: `useLocalSearchParams<{ idea: string }>()`
- Preview card di atas persona grid yang menampilkan ide user (read-only)
- Jika `idea` kosong (edge case, user akses langsung), redirect ke `/idea-input`

Ubah `handleStart`:
- Gunakan `idea` dari params, bukan dari local state

### 3. `app/(main)/debate.tsx` — MODIFY

Line 54, ubah:
```
onPress={() => router.push('/(main)/persona-select')}
```
Menjadi:
```
onPress={() => router.push('/(main)/idea-input')}
```

### 4. `app/(main)/_layout.tsx` — MODIFY

Tambahkan hidden tab screen untuk `idea-input`:
```tsx
<Tabs.Screen
  name="idea-input"
  options={{
    tabBarStyle: { display: 'none' },
  }}
/>
```

## UI Mockup: `/idea-input`

```
┌──────────────────────────────────┐
│ ← Back                           │
│                                  │
│         💡                       │
│                                  │
│   What's your idea?              │
│   Present your idea and we'll    │
│   find the right opponents       │
│                                  │
│ ┌──────────────────────────────┐ │
│ │                              │ │
│ │  (large text input area)     │ │
│ │  autoFocus                   │ │
│ │  minHeight: 160px            │ │
│ │                              │ │
│ │                              │ │
│ └──────────────────────────────┘ │
│                                  │
│ 💡 Suggestion chips (optional):  │
│ [App idea] [Business] [Tech]     │
│                                  │
│                                  │
│                                  │
│ ┌──────────────────────────────┐ │
│ │    Choose Opponents →        │ │
│ └──────────────────────────────┘ │
└──────────────────────────────────┘
```

## UI Mockup: `/persona-select` (AFTER)

```
┌──────────────────────────────────┐
│ ← Back      Choose Opponents     │
│   Select 1-3 personas            │
├──────────────────────────────────┤
│ ┌──────────────────────────────┐ │
│ │ 💬 Your idea:                │ │
│ │ "Aku mau bikin aplikasi..."  │ │
│ │                    [Edit ↗️]  │ │
│ └──────────────────────────────┘ │
│                                  │
│ [🔍 Search personas...        ] │
│                                  │
│ [All] [Easy] [Medium] [Hard]     │
│                                  │
│ 1 of 3 selected          [Clear] │
│                                  │
│ ┌────────┐ ┌────────┐            │
│ │Skeptic │ │  CEO   │            │
│ │  ⚡Easy │ │⚡Med   │            │
│ └────────┘ └────────┘            │
│ ┌────────┐ ┌────────┐            │
│ │Investor│ │Activist│            │
│ │  ⚡Med  │ │⚡Hard  │            │
│ └────────┘ └────────┘            │
│                                  │
│ ┌──────────────────────────────┐ │
│ │    Start Debate (2)          │ │
│ └──────────────────────────────┘ │
└──────────────────────────────────┘
```

Note: tombol [Edit ↗️] di idea preview bisa navigate ke `/idea-input` dengan ide yang sudah terisi (biar user bisa edit sebelum pilih persona).

## Implementation Order

1. Create `app/(main)/idea-input.tsx`
2. Register in `_layout.tsx` as hidden tab
3. Modify `debate.tsx` — change navigation target
4. Modify `persona-select.tsx` — remove topic input, accept idea params, add preview card
5. Test flow: debate home → idea-input → persona-select → start debate

## Edge Cases

- User langsung akses `/persona-select` tanpa ide (deep link, back button) → redirect ke `/idea-input`
- User navigate back dari persona-select ke idea-input → ide masih tersimpan (local state)
- Very long idea text → TextInput maxLength 500, scrollable
- Edit dari persona-select → navigate ke idea-input dengan pre-filled idea

## Risks & Tradeoffs

| Risk | Mitigation |
|------|-----------|
| Extra screen = extra tap | Minimal — hanya 1 screen baru, tapi UX jadi jauh lebih natural |
| Route params for idea (URL length) | Idea max 500 chars, URL-safe dengan encodeURIComponent |
| Suggestion chips bikin scope creep | Skip di MVP, tambah nanti sebagai enhancement |

## Out of Scope (Future Enhancements)

- AI-powered persona recommendation berdasarkan ide yang diinput
- Topic category detection (tech, business, social) → auto-filter persona
- Voice input untuk ide
- Template ideas library
