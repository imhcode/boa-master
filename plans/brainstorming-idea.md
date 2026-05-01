# BY ONE AYO — Brainstorming Idea Plan

> Fitur baru: Sub-type debate "Brainstorming" — multi-agent ideasi kolaboratif,
> tanpa dinamika musuh/ally. Fokus: menghasilkan output terstruktur + revisi.

---

## 1. Konsep

Brainstorming mode adalah sub-type dari debate engine, tapi dengan DNA yang berbeda:

| Aspek | Debate (existing) | Brainstorming (baru) |
|-------|-------------------|---------------------|
| Tujuan | Menguji ide, cari ally/musuh | Mengeksplorasi & memperkaya ide |
| Dinamika | Adversarial (attack/defend) | Kolaboratif (build/expand/challenge) |
| Tension | Ada, naik-turun | Tidak ada (atau sangat minimal: "excitement") |
| Alignment | Ally/opponent/neutral | Tidak ada — semua participant setara |
| Auto Attack | Ada | TIDAK ADA |
| Coalition | Ada | TIDAK ADA |
| Scoring | Logic/defense/consistency | Tidak ada skor kompetitif |
| Output | Score card + insight | Output terstruktur (brainstorm result) |
| End condition | Turn limit / walk out / ally semua | User puas / max turns / user request end |
| Revisi | Tidak ada | YA — user bisa minta revisi per poin |

### Intisari:
1. User input 1 ide
2. 3-5 agent membahas dari berbagai perspektif
3. Agent saling build satu sama lain (bukan saling serang)
4. Di akhir, generate output terstruktur: Strengths, Weaknesses, Opportunities, Risks, Suggestions
5. User bisa meminta revisi per bagian output → agent refine → output baru

---

## 2. Arsitektur: Reuse vs New

**Strategi: Reuse sebanyak mungkin, override behavior yang berbeda.**

### 2.1 Yang REUSE dari debate engine:
- `DebateEngine` class (main orchestrator) — dipakai sebagai base
- `LLMClient` — sama persis
- `DebateService` — pattern-nya sama, tapi brainstorm service terpisah
- WebSocket gateway — namespace sama, event berbeda
- Database entities — reuse `debates`, `agents`, `turns` (dengan mode='brainstorm')
- Persona system — reuse persona library yang sama
- Streaming infrastructure — AsyncGenerator pattern sama persis

### 2.2 Yang BARU (override/extension):
- `BrainstormEngine` — extends/delegates DebateEngine dengan behavior kolaboratif
- `BrainstormService` — service terpisah dari DebateService
- `BrainstormController` — REST endpoints terpisah
- `BrainstormGateway` atau extend existing gateway — WS events berbeda
- `brainstorm-prompts.ts` — prompt architecture khusus brainstorm
- Brainstorm-specific types — state machine tanpa tension/alignment
- Output generator — fungsi yang merangkum hasil brainstorm jadi output terstruktur
- Revision system — user bisa minta revisi per bagian

### 2.3 Yang TIDAK DIPAKAI:
- Tension system (auto attack, coalition, last stand)
- Alignment/trust system
- Scoring system (logic/defense/consistency)
- Heart rate simulation
- Action buttons (counter/defend/calm/walk_out)

---

## 3. Backend Implementation

### 3.1 Types — `server/src/types/brainstorm.types.ts`

```typescript
export type BrainstormPhase =
  | 'idle'           // belum mulai
  | 'opening'        // agent pertama membuka diskusi
  | 'discussion'     // agent saling build
  | 'synthesizing'   // AI merangkum jadi output
  | 'revision'       // user minta revisi
  | 'done';          // brainstorm selesai

export type AgentRole =
  | 'facilitator'    // memandu diskusi, menjaga flow
  | 'builder'        | 'challenger'     // challenge ide, cari kelemahan
  | 'innovator';     // propose ide kreatif, pivot

export interface BrainstormOutput {
  summary: string;
  strengths: string[];       // kekuatan ide
  weaknesses: string[];      // kelemahan/celah
  opportunities: string[];   // peluang pasar/teknologi
  risks: string[];           // risiko utama
  suggestions: string[];     // saran aksi konkret
  unansweredQuestions: string[]; // pertanyaan yang perlu dijawab user
  nextSteps: string[];       // rekomendasi langkah selanjutnya
}

export interface BrainstormRevision {
  section: keyof BrainstormOutput;  // bagian mana yang direvisi
  instruction: string;               // instruksi revisi dari user
  original: string[];                 // isi sebelum revisi
  revised: string[];                  // isi sesudah revisi
}

export interface StartBrainstormDto {
  idea: string;
  agents: string[];           // persona keys
  focus?: string;             // optional: fokus tertentu (misal "market fit", "technical feasibility")
  language?: 'id' | 'en';
}

export interface BrainstormMessageDto {
  type: 'continue' | 'reply' | 'revise' | 'end';
  text?: string;              // untuk reply
  revision?: {
    section: keyof BrainstormOutput;
    instruction: string;
  };
}
```

### 3.2 Brainstorm Engine — `server/src/engine/brainstorm-engine.ts`

Class utama yang mengatur flow brainstorm. Struktur mirip `DebateEngine` tapi lebih sederhana.

**Key behavior:**
- Tidak ada tension, alignment, trust, HR
- Turn order: weighted random tapi lebih toward facilitator yang buka/tutup
- Setiap agent punya `role` (facilitator/builder/challenger/innovator)
- Agent bisa mention agent lain (reuse room awareness)
- Reaction chain tetap ada (agent bisa react ke agent lain)
- Max concurrent agents: 2 (sama seperti debate multi)
- Context window: last 8-10 turns + topic + focus

**State machine:**

```
idle → opening → discussion (loop) → synthesizing → done
                                                    ↕
                                                  revision
```

**Flow per turn:**
1. User input / auto-continue
2. Select next agent (weighted, prefer facilitator di awal/akhir)
3. Build prompt (brainstorm-specific)
4. Stream response
5. Emit to client via WebSocket
6. Check: apakah cukup material? → synthesizing
7. Generate BrainstormOutput via LLM
8. Present to user
9. User bisa: accept, revise section, atau continue discussion

### 3.3 Brainstorm Prompts — `server/src/engine/brainstorm-prompts.ts`

**System prompt structure (berbeda dari debate):**

```
You are {name}. {title}.
Role in this brainstorm: {facilitator|builder|challenger|innovator}

## Your Role
{role-specific instructions}

## Topic
"{idea}"
{focus ? `Focus area: ${focus}` : ''}

## Brainstorm Rules
- BUILD on ideas, don't attack them
- Ask clarifying questions when needed
- Propose concrete improvements
- If you see a risk, frame it as a question, not a criticism
- Stay in character but be CONSTRUCTIVE
- 2-4 sentences per response
- Respond in {language}
```

**Role-specific instructions:**

| Role | Behavior |
|------|----------|
| Facilitator | Summarize, redirect, ensure all angles covered, ask "what about X?" |
| Builder | Expand on ideas, add details, connect dots, propose features |
| Challenger | Ask tough questions, find gaps, play devil's advocate (but constructively) |
| Innovator | Propose creative pivots, "what if we...", suggest alternatives |

**Synthesis prompt** (untuk generate output terstruktur):

```
Given this brainstorm conversation about "{topic}":
{conversation history}

Generate a structured output as JSON:
{
  "summary": "2-3 sentence overview",
  "strengths": ["...", "..."],
  "weaknesses": ["...", "..."],
  "opportunities": ["...", "..."],
  "risks": ["...", "..."],
  "suggestions": ["...", "..."],
  "unansweredQuestions": ["...", "..."],
  "nextSteps": ["...", "..."]
}
```

**Revision prompt:**

```
Original {section}:
{original content}

User's revision request: "{instruction}"

Conversation context:
{relevant conversation turns}

Revise the {section} based on the user's feedback.
Keep what's still valid, add what's new, remove what's wrong.
Output as JSON array of strings.
```

### 3.4 Brainstorm Service — `server/src/brainstorm/brainstorm.service.ts`

Pattern mirip `DebateService`:
- `startBrainstorm(userId, dto)` → create engine, save to DB, return session
- `processMessage(id, userId, dto)` → process user message, stream response
- `processRevision(id, userId, dto)` → handle revision request
- `endBrainstorm(id, userId)` → finalize, save output
- `getBrainstorm(id)` → get current state (reconnect)
- `getHistory(userId, page, limit)` → list past brainstorms

**DB reuse:**
- `debates` table: `mode = 'brainstorm'`, `result` column holds `BrainstormOutput`
- `agents` table: same, `style` field could store brainstorm role
- `turns` table: same, `metadata` holds brainstorm-specific info
- `scores` table: NOT used (no scoring)

### 3.5 Brainstorm Controller — `server/src/brainstorm/brainstorm.controller.ts`

```
POST /brainstorm/start          → startBrainstorm
POST /brainstorm/:id/message    → processMessage (user reply/continue)
POST /brainstorm/:id/revise     → processRevision (revise output section)
POST /brainstorm/:id/end        → endBrainstorm
GET  /brainstorm/:id            → getBrainstorm (state for reconnect)
GET  /brainstorm/:id/output     → get final output
GET  /brainstorm/history        → list past brainstorms
```

### 3.6 WebSocket Events — Extend existing gateway

**Add to WebsocketGateway (or create BrainstormGateway):**

```
# Client → Server
brainstorm:join          { brainstormId }
brainstorm:leave         { brainstormId }
brainstorm:message       { brainstormId, text }
brainstorm:revise        { brainstormId, section, instruction }
brainstorm:continue      { brainstormId }  // auto-continue discussion
brainstorm:end           { brainstormId }
brainstorm:typing        { brainstormId }

# Server → Client
brainstorm:state         { full state snapshot }
brainstorm:agent:speaking { name, role }
brainstorm:agent:message  { chunk streaming }
brainstorm:agent:done     { name, message, role }
brainstorm:phase_change   { oldPhase, newPhase }
brainstorm:output         { BrainstormOutput }  // final output
brainstorm:revision       { section, original, revised }
brainstorm:turn_count     { current, max }
brainstorm:reaction_chain:start
brainstorm:reaction_chain:end
```

### 3.7 Auto-Continue Mechanism

Berbeda dari debate yang menunggu user setiap turn, brainstorm bisa auto-continue:
- Setelah user input, 2-3 agent response (staggered)
- Setelah agent selesai, prompt user: "Tambah input, lanjutkan diskusi, atau lihat hasil?"
- Jika user pilih "lanjutkan" → agents continue discussion tanpa user input (2-3 turns)
- Auto-continue max: 3 berturut-turut tanpa user input

### 3.8 Synthesis Trigger

Brainstorm berpindah ke phase `synthesizing` ketika:
- User meminta "lihat hasil"
- Turn count mencapai `maxTurns` (default: 20)
- Agent facilitator menilai cukup material (LLM judgment)

---

## 4. Frontend Implementation

### 4.1 Route — `mobile/app/(main)/brainstorm/`

```
app/(main)/
  brainstorm/
    input.tsx          → input ide + pilih agent (reuses idea-input pattern)
    [id].tsx           → main brainstorm session UI
    output/[id].tsx    → hasil brainstorm + revision UI
```

### 4.2 Tab Modification — `mobile/app/(main)/(tabs)/_layout.tsx`

Tambah tab baru "Brainstorm" di posisi pertama (sebelum Debate):

```
Tabs: [Brainstorm] [Debate] [History] [Ranks] [Profile]
```

Icon: `bulb` / `bulb-outline` dari Ionicons.

### 4.3 Home Screen — `mobile/app/(main)/(tabs)/brainstorm.tsx`

Landing page brainstorm:
- Hero: "Explore your idea with AI" / "Kembangkan idemu bersama AI"
- "Start Brainstorm" button
- Recent brainstorm history (last 3)
- Suggestion chips untuk ide

### 4.4 Input Screen — `mobile/app/(main)/brainstorm/input.tsx`

Similar ke `idea-input.tsx` tapi dengan:
- Input ide (reuse)
- Pilih persona (3-5, dari persona library)
- Optional: pilih focus area (market, technical, creative, social)
- "Start Brainstorm" button
- Default agents: Facilitator (CEO), Builder (Product Manager), Challenger (Skeptic), Innovator (Developer)

### 4.5 Session Screen — `mobile/app/(main)/brainstorm/[id].tsx`

UI brainstorm session:

```
┌──────────────────────────────────────────┐
│ Top Bar                                   │
│ Topic: "{idea}"              Phase: Disc  │
│ [CEO 🎤] [PM 🧱] [Skeptic ❓] [Dev 💡]   │
├──────────────────────────────────────────┤
│ Chat messages (streaming)                 │
│ - Agent roles shown as badges            │
│ - Typing indicators                      │
│ - Mention highlights                     │
├──────────────────────────────────────────┤
│ Bottom                                    │
│ [Continue] [Reply] [See Results]         │
└──────────────────────────────────────────┘
```

**Perbedaan dengan debate UI:**
- Tidak ada tension bar, alignment indicator
- Tidak ada action buttons (counter/defend/calm/walk)
- Ada role badges per agent (facilitator/builder/challenger/innovator)
- Ada "See Results" button yang trigger synthesis
- More relaxed visual style (warna softer, bukan red/dark cinematic)

### 4.6 Output Screen — `mobile/app/(main)/brainstorm/output/[id].tsx`

Hasil brainstorm + revision:

```
┌──────────────────────────────────────────┐
│ Summary                                   │
│ {summary text}                            │
├──────────────────────────────────────────┤
│ 💪 Strengths                     [✏️ Edit]│
│ • Strength 1                    [✏️]     │
│ • Strength 2                    [✏️]     │
├──────────────────────────────────────────┤
│ ⚠️ Weaknesses                    [✏️ Edit]│
│ • Weakness 1                    [✏️]     │
│ • Weakness 2                    [✏️]     │
├──────────────────────────────────────────┤
│ 🚀 Opportunities                  [✏️ Edit]│
│ • Opportunity 1                 [✏️]     │
├──────────────────────────────────────────┤
│ ⚡ Risks                         [✏️ Edit]│
│ • Risk 1                        [✏️]     │
├──────────────────────────────────────────┤
│ 💡 Suggestions                   [✏️ Edit]│
│ • Suggestion 1                  [✏️]     │
├──────────────────────────────────────────┤
│ ❓ Unanswered Questions           [✏️ Edit]│
│ • Question 1                    [✏️]     │
├──────────────────────────────────────────┤
│ ➡️ Next Steps                    [✏️ Edit]│
│ • Step 1                        [✏️]     │
├──────────────────────────────────────────┤
│         [🔄 Continue Discussion]         │
│         [✅ Accept All]                   │
│         [📤 Share]                       │
└──────────────────────────────────────────┘
```

**Revision flow:**
1. User tap [✏️] di item → input dialog muncul
2. User ketik instruksi revisi (misal: "Jelaskan lebih detail tentang market size")
3. Kirim ke backend → agent revise → output baru
4. Diff visualization: strikethrough original, highlight revised
5. User bisa revise berulang kali

### 4.7 Store — `mobile/src/store/brainstormStore.ts`

```typescript
interface BrainstormStore {
  currentBrainstorm: BrainstormSession | null;
  turns: BrainstormMessage[];
  output: BrainstormOutput | null;
  revisions: BrainstormRevision[];
  phase: BrainstormPhase;
  isStreaming: boolean;
  agents: BrainstormAgent[];

  // Actions
  startBrainstorm: (idea, agents, focus?) => void;
  addTurn: (turn) => void;
  setOutput: (output) => void;
  addRevision: (revision) => void;
  setPhase: (phase) => void;
  setStreaming: (bool) => void;
  resetBrainstorm: () => void;
}
```

### 4.8 Hook — `mobile/src/hooks/useBrainstormSocket.ts`

WebSocket hook khusus brainstorm. Pattern sama seperti `useDebateSocket` tapi handle event brainstorm.

---

## 5. Persona Assignment untuk Brainstorm

Default persona + role mapping:

| Persona | Default Role | Kapan Dipakai |
|---------|-------------|---------------|
| CEO | Facilitator | Default — memandu diskusi |
| Product Manager | Builder | Ekspansi fitur, user perspective |
| Skeptic | Challenger | Devil's advocate |
| Developer | Innovator | Teknis, alternatif |
| Investor | Challenger | Financial feasibility |
| Marketer | Builder | Market perspective |
| AI Researcher | Innovator | Tech possibilities |
| Guru | Facilitator | Edukatif, menjelaskan |

User bisa override role (optional, MVP: auto-assign berdasarkan persona).

---

## 6. End Conditions

| Condition | Behavior |
|-----------|----------|
| User tap "See Results" | Force synthesis, generate output |
| Turn limit (20) | Auto synthesis |
| User tap "Accept All" | Finalize, save to history |
| Auto-continue 3x tanpa input | Prompt user untuk input atau end |
| User idle 60s | Hint: "Tambah perspektifmu?" |

---

## 7. Data Flow

```
User input ide + pilih agents
  ↓
POST /brainstorm/start
  ← session ID + agents + phase=opening
  ↓
WebSocket: brainstorm:join
  ← state snapshot
  ↓
Agent facilitator opens (streaming)
  ← brainstorm:agent:speaking → brainstorm:agent:message* → brainstorm:agent:done
  ↓
Agent builder expands (streaming, staggered)
  ↓
Agent challenger questions (streaming)
  ↓
User input / tap "Continue" / tap "See Results"
  ↓
[loop discussion or]
  ↓
Synthesis (LLM call)
  ← brainstorm:output { BrainstormOutput }
  ↓
User reviews output
  ↓
Option A: Accept → save, done
Option B: Revise section → POST /brainstorm/:id/revise
  ← brainstorm:revision { original, revised }
  ↓
Option C: Continue discussion → back to discussion loop
  ↓
Final: save to history, show share option
```

---

## 8. Database Changes

**Minimal — reuse existing tables:**

`debates` table:
- `mode` enum: tambah `'brainstorm'` → `'1v1' | '1v2' | '2v2' | 'brainstorm'`
- `result` JSONB: untuk brainstorm, berisi `BrainstormOutput`

`agents` table:
- `style` field: bisa menyimpan brainstorm role (overlap OK)

`turns` table:
- `turn_type` enum: tambah `'brainstorm_agent'`, `'brainstorm_user'`, `'synthesis'`, `'revision'`
- `metadata` JSONB: menyimpan `{ role: 'facilitator', ... }`, revision info

**No new tables needed for MVP.**

---

## 9. Implementation Phases

### Phase 1: Backend Core (Prioritas)
1. Add `brainstorm` to `DebateMode` enum in entity
2. Create `brainstorm.types.ts`
3. Create `brainstorm-prompts.ts` (system, turn, synthesis, revision)
4. Create `BrainstormEngine` class
5. Create `brainstorm.service.ts`
6. Create `brainstorm.controller.ts`
7. Add brainstorm WebSocket events to gateway
8. Add DB migration for mode enum
9. Test with curl/Postman

### Phase 2: Frontend Core
1. Create `brainstormStore.ts`
2. Create `useBrainstormSocket.ts`
3. Create brainstorm tab + home screen
4. Create brainstorm input screen
5. Create brainstorm session screen
6. Create output + revision screen

### Phase 3: Polish
1. Typing indicators
2. Mention highlights
3. Revision diff visualization
4. Share functionality
5. Suggestion chips untuk revision
6. Animation transitions

---

## 10. Keputusan Design

| # | Pertanyaan | Keputusan |
|---|-----------|-----------|
| 1 | Auto-assign role vs user choose? | Auto-assign default, tapi ada toggle untuk user override role per agent |
| 2 | Rate limit brainstorm? | Terpisah: 3 brainstorm/hari + 5 debate/hari (free tier) |
| 3 | Export format? | PDF export (polished, pakai library seperti `@react-pdf/renderer` atau server-side generation) |
| 4 | History placement? | Merge di tab History yang sama, ada filter toggle: Debate / Brainstorm / All |
| 5 | Revision handler? | AI general — 1 LLM call khusus revision (lebih cepat & murah, bukan multi-agent) |
| 6 | Language support? | Sama seperti debate — id/en toggle |
