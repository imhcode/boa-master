# Plan: Bilingual Agent (Indonesian + English) + Language Switcher

## Goal

Buat sistem bilingual untuk AI agent response dan UI app. User bisa switch bahasa di Settings. Default: Bahasa Indonesia. Jika setting = Indonesia, agent balas pakai bahasa Indonesia.

## Current State

- **Server prompt** (`server/src/engine/prompts.ts`): Semua prompt dalam English — `buildSystemPrompt`, `buildTurnPrompt`, `buildAutoAttackPrompt`, `buildLastStandPrompt`. Tidak ada parameter bahasa.
- **Persona data** (`server/src/data/personas.ts`): `system_prompt`, `opening_style`, `counter_style`, `escalation_trigger`, `deescalation_trigger` — semua hardcoded English.
- **UI Store** (`mobile/src/store/uiStore.ts`): Punya `theme`, `soundEnabled`, `hapticEnabled` — belum ada `language`.
- **Profile screen** (`mobile/app/(main)/profile.tsx`): Settings section cuma ada Sound + Haptic toggle.
- **StartDebateBody DTO** (`server/src/debate/debate.service.ts`): Tidak ada field `language`.
- **DebateEngine.init()** (`server/src/engine/debate-engine.ts`): Tidak menerima parameter language.

## Approach

### Strategy: Prompt-level language injection (NOT persona duplication)

Daripada membuat 2x versi persona prompt (EN + ID), lebih efisien inject instruksi bahasa ke dalam system prompt. Persona tetap satu set data, tapi prompt builder menambahkan instruction: "You MUST respond in Indonesian" atau "You MUST respond in English".

**Keuntungan:**
- Tidak perlu duplikasi 20 persona prompts
- Bisa ditambah bahasa lain di masa depan tanpa rewrite persona
- Language preference masuk via `StartDebateBody.language` → engine → prompt context

---

## Step-by-Step Plan

### Phase 1: Server-side — Language Support

#### Step 1.1: Tambah field `language` ke `PromptContext`
- **File:** `server/src/engine/prompts.ts`
- Tambah `language: 'id' | 'en'` ke interface `PromptContext`

#### Step 1.2: Inject instruksi bahasa ke semua prompt builders
- **File:** `server/src/engine/prompts.ts`
- Di `buildSystemPrompt()`: tambahkan section:
  ```
  ## Language
  - IMPORTANT: You MUST respond in [Bahasa Indonesia | English]
  - All your messages, critiques, and questions must be in the specified language
  - Do NOT mix languages
  ```
- Di `buildTurnPrompt()`: reinforce bahasa instruction
- Di `buildAutoAttackPrompt()`: reinforce bahasa instruction
- Di `buildLastStandPrompt()`: reinforce bahasa instruction

#### Step 1.3: Tambah field `language` ke `DebateEngine`
- **File:** `server/src/engine/debate-engine.ts`
- Tambah property `private language: 'id' | 'en' = 'id'`
- Update `init()` signature: tambah `language?: 'id' | 'en'` param
- Pass `language` ke `PromptContext` di semua tempat yang build prompt

#### Step 1.4: Tambah field `language` ke `StartDebateBody` DTO
- **File:** `server/src/debate/debate.service.ts`
- `StartDebateBody` tambah `language?: 'id' | 'en'`
- Pass ke `engine.init()` call

#### Step 1.5: Thread language through websocket handler
- **File:** `server/src/websocket/websocket.gateway.ts`
- Di `handleMessage()`: pass language dari activeDebate ke engine jika perlu (atau engine sudah punya state language dari init)

### Phase 2: Mobile-side — Language Preference

#### Step 2.1: Tambah `language` state ke UIStore
- **File:** `mobile/src/store/uiStore.ts`
- Tambah `language: 'id' | 'en'` (default: `'id'`)
- Tambah action `setLanguage(lang: 'id' | 'en')`
- Persist ke `AsyncStorage` supaya survive app restart

#### Step 2.2: Tambah language picker di Profile/Settings
- **File:** `mobile/app/(main)/profile.tsx`
- Di section Settings, tambah Language selector (bukan toggle — 2 pilihan: 🇮🇩 Indonesia / 🇬🇧 English)
- Pakai `useUIStore().language` dan `setLanguage()`

#### Step 2.3: Kirim language saat start debate
- **File:** `mobile/app/(main)/persona-select.tsx`
- Di `handleStart()`, baca `useUIStore.getState().language`
- Kirim `{ idea, agents, language }` ke `/debate/start`

#### Step 2.4: Update TypeScript types
- **File:** `mobile/src/types/index.ts`
- Update `StartDebateRequest` interface: tambah `language?: 'id' | 'en'`

### Phase 3: Persona Description Bilingual (Optional Enhancement)

#### Step 3.1: Tambah `description_id` ke PersonaConfig
- **File:** `server/src/data/personas.ts`
- Tambah field opsional `description_id?: string` untuk deskripsi persona dalam bahasa Indonesia
- Mobile persona card bisa tampilkan description sesuai language preference

#### Step 3.2: Mobile persona card gunakan description_id
- **File:** `mobile/src/components/PersonaCard.tsx`
- Jika `language === 'id'` dan persona punya `description_id`, tampilkan itu
- Fallback ke `description` (English)

### Phase 4: Testing & Verification

#### Step 4.1: Server build
```bash
cd server && npm run build
```

#### Step 4.2: Manual test
1. Buka app → Settings → switch ke English → mulai debate → agent harus jawab English
2. Switch ke Indonesia → mulai debate baru → agent harus jawab Indonesian
3. Reopen app → setting language harus persist

---

## Files to Change

| File | Change |
|------|--------|
| `server/src/engine/prompts.ts` | Tambah `language` ke PromptContext, inject instruksi bahasa di 4 prompt builders |
| `server/src/engine/debate-engine.ts` | Tambah `language` property, update init(), pass ke PromptContext |
| `server/src/debate/debate.service.ts` | Tambah `language` ke StartDebateBody, pass ke engine.init() |
| `mobile/src/store/uiStore.ts` | Tambah `language` state + `setLanguage` action + AsyncStorage persist |
| `mobile/app/(main)/profile.tsx` | Tambah language picker di Settings section |
| `mobile/app/(main)/persona-select.tsx` | Kirim `language` di request body |
| `mobile/src/types/index.ts` | Update `StartDebateRequest` dengan `language` field |
| `server/src/data/personas.ts` | Tambah `description_id` field (optional, Phase 3) |
| `mobile/src/components/PersonaCard.tsx` | Gunakan `description_id` jika language=id (Phase 3) |

## Risks & Tradeoffs

1. **LLM language compliance** — Instruksi "respond in Indonesian" bisa di-ignore oleh model. Mitigasi: taruh di system prompt (weight tinggi), bukan di user prompt. Test dengan beberapa model.

2. **Persona voice quality in Indonesian** — Beberapa persona punya voice khas English (e.g., The Machiavellian's "Let me tell you what's really happening here"). Translating voice style perlu test — instruksi umum "respond in Indonesian" mungkin tidak cukup untuk semua persona.

3. **Existing debates** — Debate yang sudah aktif saat user ganti language tidak akan berubah (language diset saat startDebate, bukan per-turn). Ini acceptable karena konsistensi dalam satu debate.

4. **AsyncStorage race** — Pastikan language value terbaca sebelum dipakai. Gunakan initial value dari store (default 'id') lalu hydrate dari storage.

## Open Questions

- Apakah perlu translate persona `name` dan `title` juga? (e.g., "The Skeptic" → "Sang Skeptis"?) — **Recommendation: NO, biarkan nama persona tetap English (itu nama/judul, bukan UI text)**
- Apakah auto-attack dan last stand prompt perlu instruksi bahasa terpisah? — **Ya, sudah dicover di plan (Step 1.2)**
