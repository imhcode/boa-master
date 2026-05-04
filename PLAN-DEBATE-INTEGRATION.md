# BY ONE AYO — Plan Integrasi Fitur Debate Tab

## Overview
Integrasi 3 fitur utama di debate tab yang masih kosong:
1. **Quick Match** — auto-pilih persona & mulai debate tanpa manual select
2. **Multi-Agent Debate** — debat vs 2-3 AI sekaligus (vs 1 sekarang)
3. **XP / Debates / Win Rate stats** — persisten dari server, bukan lokal zustand

## Architecture Audit (Saat Ini)

### Yang Sudah Ada ✅
- `User` entity: field `xp`, `level`, `debates_completed` ✅
- `Score` entity: field `xp_gained`, `logic_score`, `total_score`, dll ✅
- `scoring.ts`: fungsi `scoreTurn()`, `calculateFinalScore()`, `calculateDebateResult()` ✅
- `debate.service.ts`: save score ke DB saat debate finish ✅
- `GET /auth/me`: return `totalXP`, `level`, `debatesCount` ✅
- `debate.controller.ts`: `POST /debate/start`, `POST /debate/action`, `GET /debate/:id`, `GET /debate/history` ✅
- WebSocket events: `debate:end` dengan result + score ✅
- Mobile `useDebateSocket`: listener `onEnd` menerima result ✅
- `persona-select.tsx`: multi-select persona (max 3) ✅
- `debate.service.ts`: `mode` field support `'1v1'`, `'1v2'`, `'1v3'` ✅
- Debate engine sudah handle multi-agent (coalition, clash, room awareness) ✅

### Yang Hilang ❌
1. **user.xp & user.debates_completed TIDAK pernah di-update** setelah debate finish — score disimpan di tabel `scores`, tapi user stats tidak di-increment
2. **Tidak ada `GET /debate/stats`** endpoint untuk fetch win rate / total debates / avg score
3. **Mobile `userStore` (zustand) read-only dari local** — tidak sync dari server, reset tiap restart
4. **Quick Match** — tidak ada endpoint `POST /debate/quickmatch`, mobile button `onPress` kosong
5. **Win Rate** — tidak ada logic winner/loser di `debate.result`, dan field tidak ada di User entity
6. **Leaderboard** — controller & service kosong, mobile pakai placeholder hardcoded

---

## Phase 1: Server — Persist User Stats (Foundation)
**Estimasi: ~1-2 jam**

### Step 1.1: Update user stats saat debate finish
**File:** `server/src/debate/debate.service.ts`

Saat `finishDebate()` save score (line ~939), tambahkan:
```typescript
// Increment user stats
await this.userRepo.increment(
  { id: userId },
  {
    xp: fullScore.xpEarned,
    debates_completed: 1,
  }
);
// Recalculate level (simple XP table)
const updatedUser = await this.userRepo.findOne({ where: { id: userId } });
if (updatedUser) {
  updatedUser.level = calculateLevel(updatedUser.xp);
  await this.userRepo.save(updatedUser);
}
```

Buat helper `calculateLevel()` di `scoring.ts`:
- Level 1: 0 XP
- Level 2: 100 XP
- Level N: `Math.floor(100 * Math.pow(1.5, N-1))` total XP required
- Atau existing `LevelInfo` calculation if already defined

### Step 1.2: Tambah field `wins` di User entity
**File:** `server/src/entities/user.entity.ts`

Tambah kolom:
```typescript
@Column({ type: 'int', default: 0 })
wins: number;
```

### Step 1.3: Definisikan logic "Win"
**File:** `server/src/engine/scoring.ts`

Grade-based win logic (simple & existing):
- Grade A, B, S = **WIN** (total >= 60)
- Grade C = **DRAW** (total 40-59)
- Grade D, F = **LOSS** (total < 40)

Di `finishDebate()`, setelah save score:
```typescript
const isWin = ['S', 'A', 'B'].includes(fullScore.grade);
if (isWin) {
  await this.userRepo.increment({ id: userId }, { wins: 1 });
}
```

### Step 1.4: Buat endpoint `GET /debate/stats`
**File:** `server/src/debate/debate.controller.ts` + `debate.service.ts`

```
GET /debate/stats
Response:
{
  totalDebates: number,
  wins: number,
  losses: number,
  draws: number,
  winRate: number,        // wins / totalDebates * 100
  avgScore: number,        // avg total_score from scores table
  bestScore: number,       // max total_score
  totalXP: number,
  level: number,
  xpToNextLevel: number,
  recentGrades: string[],  // last 5 grades
}
```

Service logic: query `scores` table + `users` table aggregate.

### Step 1.5: Generate migration
```bash
npx typeorm migration:generate src/migrations/AddWinsColumn -d src/data-source.ts
npx typeorm migration:run -d src/data-source.ts
```

**Verification:**
- `curl GET /auth/me` → return `totalXP`, `debatesCount`, `wins`
- `curl GET /debate/stats` → return full stats
- Setelah debate selesai, user.xp & user.debates_completed bertambah

---

## Phase 2: Mobile — Sync Stats dari Server
**Estimasi: ~1-2 jam**

### Step 2.1: Update userStore untuk fetch & persist dari server
**File:** `mobile/src/store/userStore.ts`

Tambah actions:
```typescript
fetchStats: async () => {
  const { data } = await apiClient.get('/debate/stats');
  set({
    xp: data.totalXP,
    level: data.level,
    totalDebates: data.totalDebates,
    wins: data.wins,
    winRate: data.winRate,
    avgScore: data.avgScore,
    bestScore: data.bestScore,
  });
},
fetchProfile: async () => {
  const { data } = await apiClient.get('/auth/me');
  set({
    xp: data.totalXP,
    level: data.level,
    totalDebates: data.debatesCount,
  });
},
```

Tambah field baru ke store:
```typescript
wins: number;        // default 0
losses: number;      // default 0
draws: number;       // default 0
winRate: number;     // default 0
avgScore: number;    // default 0
bestScore: number;   // default 0
```

### Step 2.2: Fetch stats saat app launch & debate end
**File:** `mobile/app/(main)/(tabs)/_layout.tsx`

Di `_layout.tsx` (tab navigator), panggil `fetchStats()` on mount:
```typescript
useEffect(() => {
  useUserStore.getState().fetchStats();
}, []);
```

**File:** `mobile/src/hooks/useDebateSocket.ts` (atau screen yang handle onEnd)

Saat `onEnd` callback:
```typescript
onEnd: async (data) => {
  await useUserStore.getState().fetchStats(); // refresh dari server
  // navigate ke result screen
}
```

### Step 2.3: Update DebateScreen stats box
**File:** `mobile/app/(main)/(tabs)/debate.tsx`

Ganti static display jadi live dari store:
- XP → `userStore.xp`
- Debates → `userStore.totalDebates`
- Win Rate → `userStore.winRate + '%'`
- Best Score → `userStore.bestScore`

### Step 2.4: Handle guest users (no auth)
Untuk guest mode (tanpa JWT), stats endpoint perlu handle `userId = 'anonymous'`.
Opsi:
- **A)** Skip stats sync untuk guest, tampilkan "Login to track stats"
- **B)** Simpan stats lokal via AsyncStorage (persist tapi device-only)

**Rekomendasi: Opsi A** dulu — guest lihat placeholder, login untuk persist.

**Verification:**
- Buka app → stats box terisi dari server (bukan 0)
- Selesai debate → stats refresh otomatis
- Restart app → stats tetap ada (dari server)

---

## Phase 3: Quick Match
**Estimasi: ~1 jam**

### Step 3.1: Server endpoint `POST /debate/quickmatch`
**File:** `server/src/debate/debate.controller.ts` + `debate.service.ts`

```
POST /debate/quickmatch
Body: { topic: string } (opsional, kalau kosong random topic)
Logic:
1. Random select 1 persona (non-premium, difficulty 'easy' atau 'medium')
2. Auto create debate dengan mode '1v1'
3. Return { debateId, persona, topic }
```

Service method:
```typescript
async quickMatch(userId: string, topic?: string) {
  const personas = PERSONAS.filter(p => !p.is_premium && ['easy', 'medium'].includes(p.difficulty));
  const persona = personas[Math.floor(Math.random() * personas.length)];
  const debateTopic = topic || this.randomTopic(); // pool of interesting topics
  
  return this.startDebate(userId, {
    topic: debateTopic,
    mode: '1v1',
    agentKeys: [persona.key],
  });
}
```

### Step 3.2: Mobile — wire Quick Match button
**File:** `mobile/app/(main)/(tabs)/debate.tsx`

```typescript
const handleQuickMatch = async () => {
  try {
    const { data } = await apiClient.post('/debate/quickmatch', {});
    router.push({
      pathname: '/(main)/arena' as const,
      params: { debateId: data.id },
    });
  } catch (err) {
    // handle error
  }
};
```

Hubungkan ke button Quick Match yang sudah ada di UI.

**Verification:**
- Tap Quick Match → random persona selected → debate starts
- Debate berjalan normal seperti manual select

---

## Phase 4: Multi-Agent Debate Integration
**Estimasi: ~1-2 jam**

### Catatan: Multi-agent sebenarnya SUDAH jadi di server
- `persona-select.tsx` sudah support multi-select (max 3)
- `debate.service.ts` sudah handle `mode: '1v2'`, `'1v3'`
- Engine sudah handle coalition, clash, room awareness

### Yang perlu: Verify end-to-end flow

### Step 4.1: Test multi-agent debate flow
Manual test:
1. Buka persona-select → pilih 2-3 persona → continue
2. Verify `POST /debate/start` dengan `agentKeys: ['key1', 'key2']`
3. Verify debate berjalan dengan 2+ AI agents
4. Verify scoring & stats update works sama seperti 1v1

### Step 4.2: Fix jika ada bug
Kemungkinan issue:
- Agent scheduling (giliran berbicara) multi-agent
- Score aggregation untuk multi-agent (weighted avg?)
- UI display untuk multi-agent debate (scroll messages)

### Step 4.3: Mobile UI polishes
- Pastikan agent cards di arena screen bisa handle 3 agents
- Pastikan reaction chain events render correctly untuk multi-agent

**Verification:**
- Pilih 2 persona → debate berjalan → score terhitung → stats update
- Pilih 3 persona → debate berjalan → score terhitung → stats update

---

## Phase 5: Leaderboard (Lower Priority)
**Estimasi: ~2-3 jam**

### Step 5.1: Server leaderboard endpoint
**File:** `server/src/leaderboard/leaderboard.service.ts` + `leaderboard.controller.ts`

```
GET /leaderboard
Query: ?period=weekly|allTime&category=score|survive|debates
Response:
{
  entries: [
    { rank: 1, userId, displayName, avatar, score, level, debatesCompleted }
  ]
}
```

Service: query `scores` + `users`, aggregate by period.

### Step 5.2: Mobile leaderboard screen
**File:** `mobile/app/(main)/(tabs)/leaderboard.tsx`

Replace placeholder data dengan real API call.
Add loading state, error state, empty state.

### Step 5.3: Security
- Rate limit leaderboard endpoint
- Sanitize display names (XSS)
- Don't expose user IDs publicly

**Verification:**
- Leaderboard shows real data
- Guest users can view but not rank
- Pagination works

---

## Execution Order (Prioritas)

| Priority | Phase | Task | Estimasi |
|----------|-------|------|----------|
| 🔴 P0 | Phase 1 | Server: persist user stats | 1-2 jam |
| 🔴 P0 | Phase 2 | Mobile: sync stats dari server | 1-2 jam |
| 🟡 P1 | Phase 3 | Quick Match endpoint + wiring | 1 jam |
| 🟡 P1 | Phase 4 | Multi-agent E2E verification | 1-2 jam |
| 🟢 P2 | Phase 5 | Leaderboard | 2-3 jam |

**Total estimasi: 6-10 jam**

## Dependencies
```
Phase 1 (server stats) ──→ Phase 2 (mobile sync)
                      ──→ Phase 3 (quick match uses stats)
Phase 2 ──→ Phase 4 (multi-agent uses same stats flow)
Phase 1 ──→ Phase 5 (leaderboard needs user stats)
```

## Risks & Mitigations
1. **DB Migration** — field `wins` baru, perlu migration. Mitigasi: gunakan `default: 0`
2. **Guest users** — tidak punya userId persisten. Mitigasi: skip stats untuk guest, tampilkan CTA login
3. **Race condition** — multiple debates finish bersamaan, increment bisa conflict. Mitigasi: gunakan `QueryRunner` atau `INCREMENT` atomic SQL
4. **XP inflation** — balance scoring agar XP gain reasonable. Mitigasi: existing scoring.ts sudah capped
