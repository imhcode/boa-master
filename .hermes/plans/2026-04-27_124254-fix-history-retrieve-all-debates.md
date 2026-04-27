# Plan: Fix History Screen — Retrieve Full Debate History from Server

## Goal

History screen (`/history`) saat ini **hanya membaca dari Zustand local store** (`debates` array) yang hanya berisi debat yang dilakukan di session runtime saat ini. Debat yang sudah selesai dan tersimpan di server (PostgreSQL) **tidak ditampilkan**. Perlu fetch history dari server endpoint `GET /debate/history` dan merge/tampilkan semuanya.

---

## Root Cause Analysis

### Mobile (Client Side)
- `history.tsx` line 106: `const { debates } = useDebateStore()` — hanya membaca array `debates` dari Zustand store
- `debateStore.ts` line 83: `debates: []` — diinisialisasi kosong, hanya di-populate saat `endDebate()` dipanggil (line 160-184) di session yang sama
- **Tidak ada pemanggilan API** ke server untuk mengambil history dari database
- Saat app di-restart, `debates` kembali kosong → history screen menampilkan "No debates yet"

### Server (Backend Side)
- `debate.service.ts` line 555-600: `getHistory()` sudah ada dan bekerja — menerima `userId`, `page`, `limit`, return `{ debates[], pagination }`
- `debate.controller.ts` line 38-46: `GET /debate/history?page=1&limit=20` — membutuhkan auth (ada `@Req() req`)
- Endpoint mengembalikan status **semua** debate (active, finished, cancelled) — tidak ada filter `status=finished`
- Response format berbeda dari local store type (`DebateSession`):

| Field | Server Response | Local `DebateSession` |
|-------|----------------|-----------------------|
| topic | `topic` | `idea` |
| startedAt | `started_at` (Date) | `createdAt` (number timestamp) |
| agents[].mode | `mode` (mapped from `role`) | `mode` |
| result/score | `score.total`, `score.xp` | `result.logic`, `result.defense`, `result.consistency`, `result.xp` |

---

## Proposed Approach

### Strategy: Fetch from server on mount, map response to local type, show all ended debates

1. **Create a history API hook** (`useHistory`) yang fetch `GET /debate/history` saat screen di-mount
2. **Map server response** ke bentuk yang kompatibel dengan `HistoryCard` component
3. **Replace Zustand dependency** di history screen dengan data dari server
4. **Add infinite scroll / pagination** untuk load more debates

---

## Step-by-Step Plan

### Step 1: Create API function for history fetch
**File:** `mobile/src/utils/api.ts` (or new `mobile/src/services/historyService.ts`)

```ts
// Add history-specific API helper
export async function fetchDebateHistory(page = 1, limit = 20) {
  const { data } = await apiClient.get<{
    debates: ServerDebate[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }>('/debate/history', { params: { page, limit } }); // NOTE: apiClient doesn't support params yet
  return data;
}
```

**Pitfall:** `apiClient.get()` saat ini tidak support query params. Perlu ditambahkan atau hardcode di path.

### Step 2: Create `useHistory` hook
**File:** `mobile/src/hooks/useHistory.ts` (new file)

- `useEffect` → fetch page 1 on mount
- State: `debates[]`, `loading`, `error`, `hasMore`, `page`
- `loadMore()` → increment page, append results
- Map server `Debate` entity → display format compatible with `HistoryCard`

### Step 3: Define response mapping types
**File:** `mobile/src/types/index.ts` (or new `mobile/src/types/history.ts`)

```ts
interface ServerHistoryResponse {
  debates: {
    id: string;
    topic: string;
    mode: string;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    agents: { id: string; name: string; mode: string }[];
    score: { total: number; xp: number } | null;
  }[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
```

### Step 4: Update History Screen
**File:** `mobile/app/(main)/history.tsx`

- Replace `useDebateStore().debates` with `useHistory()` hook
- Filter `status === 'finished'` from server data
- Map server fields → `HistoryCard` expected props:
  - `topic` → `idea` (HistoryCard uses `item.idea`)
  - `startedAt` → `createdAt` (HistoryCard uses `item.createdAt`)
  - `score.total` / `score.xp` → `result` shape
- Add `FlatList.onEndReached` for pagination
- Add pull-to-refresh
- Show loading skeleton / spinner

### Step 5: Update `HistoryCard` props to be flexible (optional)
**File:** `mobile/app/(main)/history.tsx`

Option A: Create a `HistoryItem` type that both local and server data can be mapped to.
Option B: Update `HistoryCard` to accept either format.

**Recommended:** Option A — cleaner separation.

---

## Files Likely to Change

| File | Action |
|------|--------|
| `mobile/src/hooks/useHistory.ts` | **NEW** — fetch hook with pagination |
| `mobile/src/types/history.ts` | **NEW** — server response types + mapped type |
| `mobile/app/(main)/history.tsx` | **MODIFY** — use server data instead of Zustand store |
| `mobile/src/utils/api.ts` | **MODIFY** — add query params support to `apiClient.get()` |

---

## Tests / Validation

1. **Manual test:** Login → buat 2-3 debat → end semua → restart app → buka History → pastikan semua muncul
2. **Pagination test:** Buat > 20 debat → scroll ke bawah → pastikan load more bekerja
3. **Empty state test:** User baru tanpa debat → pastikan "No debates yet" tetap muncul
4. **Auth test:** Logout → buka history → pastikan redirect ke login (401 handler sudah ada di api.ts)
5. **Server verification:** `curl localhost:8082/debate/history -H "Authorization: Bearer <token>"` → pastikan return semua debate user

---

## Risks & Tradeoffs

| Risk | Mitigation |
|------|------------|
| Server response format mismatch | Map explicitly di hook, don't pass raw server data to components |
| `apiClient.get()` tidak support query params | Tambahkan `params` option atau append manually |
| `HistoryCard` tightly coupled to `DebateSession` type | Create adapter/mapper layer, don't modify DebateSession type |
| Debates di Zustand tidak sinkron dengan server | Consider: remove local `debates[]` from store entirely, always fetch from server |
| Performance: large history | Paginate (already supported by server), lazy load |

### Open Questions

1. **Apakah perlu merge local active debate dengan server history?** — Jika user punya debat aktif, apakah harus muncul di history? Saat ini history filter `status === 'ended'` saja.
2. **Apakah local `debates[]` di Zustand masih diperlukan?** — Bisa di-deprecate jika semua history diambil dari server.
3. **Sort order:** Server return `DESC` by `started_at`. Sesuai expectation?
