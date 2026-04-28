# Fix History Screen — End-to-End Implementation Plan

## Goal
Implementasi `history.tsx` agar fetch data dari API server (`GET /debate/history`), bukan hanya dari Zustand local store. Termasuk: mobile screen rewrite, API integration, server endpoint enhancement, dan pagination.

## Current State

### Server (sudah ada, perlu review)
- `GET /debate/history?page=1&limit=20` — **sudah ada** di `debate.controller.ts:38`
- `getHistory()` di `debate.service.ts:555` — join `agents`, map scores, return pagination
- **Masalah:** endpoint ini **tidak `@Public()`**, jadi butuh JWT token. Guest user tidak bisa akses.
- `GET /debate/:id` — sudah ada, return turns + agents + score untuk detail/replay
- `GET /debate/:id/result` — sudah ada

### Mobile (perlu rewrite total)
- `history.tsx` saat ini hanya baca `useDebateStore().debates` (in-memory Zustand)
- Tidak ada `apiClient` import, tidak ada fetch, tidak ada pagination
- Tidak ada loading state, error state, pull-to-refresh
- Data lokal hilang saat app restart (Zustand default = volatile)

### DB
- Entity `Debate`, `Agent`, `Turn`, `Score` — **sudah lengkap**, tidak perlu migrasi

---

## Approach

### Strategy: Mobile fetch dari server, fallback ke local store

1. Server: buat endpoint `GET /debate/history` yang **accessible untuk guest** (via `@Public()` dengan optional userId) atau **bypass via query param device_id** untuk guest tracking
2. Mobile: `history.tsx` fetch dari API, mapping response ke card UI yang sudah ada
3. Pagination: infinite scroll atau "Load More" button
4. Detail/Replay: sudah ada `GET /debate/:id` — tinggal wire ke navigation

---

## Step-by-Step Plan

### Step 1: Server — Buat `@Public()` history endpoint untuk guest support

**File:** `server/src/debate/debate.controller.ts`

Tambahkan endpoint baru `GET /debate/history/public` yang `@Public()`:
- Query params: `device_id` (string, untuk guest), `page`, `limit`
- Jika `device_id` diberikan → cari debates berdasarkan `device_id` di debate entity
- Jika user authenticated (JWT) → fallback ke `getHistory(userId)` yang sudah ada

**File:** `server/src/debate/debate.service.ts`

Tambahkan method `getPublicHistory(deviceId: string, page, limit)`:
- Query debates by `device_id`
- Return format sama dengan `getHistory()`

**File:** `server/src/entities/debate.entity.ts`

Tambahkan column:
```typescript
@Column({ type: 'varchar', length: 255, nullable: true, name: 'device_id' })
device_id: string | null;
```

> **Decision point:** Perlu TypeORM migration? Cek apakah project pakai `synchronize: true` di config. Jika ya, cukup tambah column di entity.

### Step 2: Server — Pastikan `getHistory` response lengkap untuk UI

**File:** `server/src/debate/debate.service.ts`

Response `getHistory` saat ini sudah punya:
- `id, topic, mode, status, currentTurn, maxTurns, startedAt, finishedAt`
- `agents: [{ id, name, mode }]`
- `score: { total, xp }`

**Yang perlu ditambahkan:**
- `score.insights` — untuk tampilkan di detail
- `score.logic, score.defense, score.consistency` — untuk grade calculation di card
- `agents[].finalAlignment` — `alignment` dari Agent entity, untuk outcome calculation

Update mapping di `getHistory()`:
```typescript
agents: d.agents.map(a => ({
  id: a.id,
  name: a.name,
  mode: a.role,
  alignment: a.alignment,  // <-- tambah ini
})),
score: scoreMap.get(d.id) ? {
  logic: scoreMap.get(d.id)!.logic_score,     // <-- tambah
  defense: scoreMap.get(d.id)!.defense_score,   // <-- tambah
  consistency: scoreMap.get(d.id)!.consistency_score, // <-- tambah
  total: scoreMap.get(d.id)!.total_score,
  xp: scoreMap.get(d.id)!.xp_gained,
  badges: scoreMap.get(d.id)!.badges,
  insights: scoreMap.get(d.id)!.insights,       // <-- tambah
} : null,
```

### Step 3: Mobile — Buat `useHistory` hook

**File:** `mobile/src/hooks/useHistory.ts` (new file)

Hook yang meng encapsulate:
- State: `debates[]`, `loading`, `error`, `pagination`, `refreshing`
- `fetchHistory(page)` — call `apiClient.get('/debate/history', { params })`
- `refresh()` — pull to refresh, reset ke page 1
- `loadMore()` — increment page, append results
- `retry()` — retry on error

Mapping server response → local type `HistoryDebate`:
```typescript
interface HistoryDebate {
  id: string;
  topic: string;
  mode: string;
  status: string;
  currentTurn: number;
  maxTurns: number;
  startedAt: string;  // ISO date
  finishedAt: string | null;
  agents: { id: string; name: string; mode: string; alignment: number }[];
  score: {
    logic: number;
    defense: number;
    consistency: number;
    total: number;
    xp: number;
    badges: unknown[] | null;
    insights: unknown | null;
  } | null;
}
```

### Step 4: Mobile — Rewrite `history.tsx`

**File:** `mobile/app/(main)/history.tsx`

Perubahan:
1. Hapus `useDebateStore` import, ganti dengan `useHistory` hook
2. Tambahkan `ActivityIndicator` untuk loading state
3. Tambahkan error state dengan retry button
4. Tambahkan `RefreshControl` untuk pull-to-refresh
5. Tambahkan pagination: "Load More" di bottom list
6. Update `HistoryCard` untuk menerima `HistoryDebate` type (bukan `DebateSession`)
7. Update `formatDate` — handle ISO string (dari server) bukan timestamp
8. Update `getGrade` — pakai `score.logic + score.defense + score.consistency`
9. Update `getOutcome` — pakai `agents[].alignment` dari server response
10. Navigasi ke replay: `router.push(/(main)/replay/${id})` — tetap sama, tapi detail akan fetch dari `GET /debate/:id`

### Step 5: Mobile — Handle guest vs authenticated user

**File:** `mobile/src/hooks/useHistory.ts`

Logic:
- Cek `useAuthStore().isAuthenticated`
- Jika authenticated → fetch `GET /debate/history` (auto include JWT token via apiClient)
- Jika guest → fetch `GET /debate/history/public?device_id=xxx`
- Device ID di-generate sekali, simpan di AsyncStorage

### Step 6: Server — Generate migration / sync (jika perlu)

Jika `synchronize: false`:
- Generate TypeORM migration untuk `device_id` column
- Jalankan migration

Jika `synchronize: true`:
- Cukup restart server, column otomatis dibuat

### Step 7: Verify end-to-end

- `tsc --noEmit` di mobile — zero errors
- `npm run build` di server — zero errors
- Test: buat debate → end debate → cek history screen → data muncul
- Test: guest user (tanpa login) → cek history screen → data muncul via device_id

---

## Files to Change

| File | Action |
|------|--------|
| `server/src/entities/debate.entity.ts` | Tambah `device_id` column |
| `server/src/debate/debate.service.ts` | Update `getHistory` response mapping + tambah `getPublicHistory` |
| `server/src/debate/debate.controller.ts` | Tambah `@Public()` endpoint `/debate/history/public` |
| `mobile/src/hooks/useHistory.ts` | **NEW** — hook untuk fetch + pagination |
| `mobile/app/(main)/history.tsx` | **REWRITE** — fetch dari API, loading/error/pagination states |

## Files Read-Only (reference)

| File | Why |
|------|-----|
| `server/src/entities/agent.entity.ts` | Reference alignment field |
| `server/src/entities/score.entity.ts` | Reference score fields |
| `mobile/src/utils/api.ts` | apiClient yang sudah ada |
| `mobile/src/store/authStore.ts` | Cek isGuest/token |
| `mobile/src/store/debateStore.ts` | Current (broken) data source |

---

## Risks & Open Questions

1. **Guest device_id tracking** — Perlu device_id unik per device. Simpan di AsyncStorage. Risk: user clear app data → history hilang. Acceptable for MVP.

2. **`synchronize: true` vs migration** — Perlu cek `ormconfig` / `app.module.ts` TypeORM config. Jika `synchronize: true`, cukup tambah column. Jika tidak, perlu migration script.

3. **History card UI type mismatch** — `DebateSession` (Zustand) vs `HistoryDebate` (API). Card perlu diadaptasi. Tidak terlalu besar karena field utama sama.

4. **Replay screen** — `GET /debate/:id` sudah ada dan return turns. Replay screen tinggal fetch dari API. Tapi ini **out of scope** untuk plan ini — fokus hanya history list.

5. **Performance** — Jika user punya ratusan debate, pagination penting. `FlatList` sudah handle virtualization. "Load More" pattern cukup untuk MVP.
