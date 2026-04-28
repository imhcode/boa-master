# Plan: Tambahkan Dirac AI + Room Awareness ke hermes.md & CLAUDE.md

## Goal

Update dua dokumen arsitektur BY ONE AYO (`hermes.md` dan `CLAUDE.md`) dengan:
1. **Dirac AI** sebagai AI Orchestrator Layer
2. **Room Awareness System** — agents tahu ada siapa di room, bisa saling mention/reply untuk ally atau clash
3. **Simultaneous Agent Thinking** — 2+ agents bisa "think" bersamaan secara realistik di 1v3+

---

## Current Context

- `hermes.md` ada di `/media/fiqi/WORK/projectsm/by-one-ayo/hermes.md` (88 baris)
- `CLAUDE.md` ada di `/media/fiqi/WORK/projectsm/by-one-ayo/CLAUDE.md` (1182 baris)
- Plan Dirac AI sudah ada di `.hermes/plans/2026-04-28_114522-...` (referensi arsitektur)
- CLAUDE.md sudah punya: Turn Order System (§10), Influence/Alliance (§3.8-3.10), Coalition (§3.10), State Machine (§32)
- **Yang belum ada**: Dirac AI layer, room awareness, simultaneous thinking, mention/reply antar agent

---

## Changes to `hermes.md`

### Lokasi insert: Setelah `## Architecture Summary` → `### Core Systems`

Tambahkan section baru:

```markdown
### AI Orchestrator Layer (Dirac)

Dirac AI berfungsi sebagai middleware antara DebateEngine dan LLM providers:
- **ComplexityRouter** — auto-route ke model murah (gpt-4o-mini) atau premium (gpt-4o) berdasarkan kompleksitas prompt
- **Context Manager** — hybrid summarization + sliding window, auto-compress history lama
- **Output Validator** — Zod schema validation untuk agent response format
- **Observability** — tracing per turn (tokens, latency, model, cost)

Dirac self-hosted sebagai Docker container (port 8000), OpenAI-compatible API.
Adapter pattern: `DiracLLMClient` implements `LLMClient` interface, fallback ke existing `ResilientLLMClient`.

### Room Awareness System

Agents di dalam debate room punya awareness:
- **Room Context** — setiap agent tahu siapa saja di room (role, persona, alignment, tension)
- **Social Graph** — agent bisa melihat relasi antar agent (ally/neutral/opponent)
- **Mention & Reply** — agent bisa mention agent lain untuk ally up atau clash
- **Simultaneous Thinking** — 2+ agents bisa "think" secara paralel (UI: multiple typing indicators)
```

### Lokasi insert: Setelah `### Constraints`

Tambahkan:

```markdown
### Dirac Architecture Flow

```
User input → Backend (DebateEngine)
  → Dirac: build context (persona + room state + summary)
  → Dirac: route to model (complexity-based)
  → LLM: generate response
  → Dirac: validate output (schema check)
  → Backend: update state (tension, alignment, room awareness)
  → Client: render + animation
```
```

---

## Changes to `CLAUDE.md`

### 1. Tambah Section Baru: `## 33. Dirac AI Orchestrator Layer`

**Lokasi:** Setelah §32 (State Machine Implementation), sebelum Development Guidelines.

Isi section:
- Arsitektur Dirac (self-hosted container, port 8000)
- ComplexityRouter config (simple→mini, complex→premium)
- Context management strategy (HybridStrategy: summarize + sliding window)
- Output validation (Zod schema untuk `AgentResponse`)
- Debate phase-based routing:
  - Opening → model murah
  - Mid-game / Clash → model premium
  - Last Stand / Coalition → model terbaik
- DiracLLMClient adapter (implements LLMClient interface)
- Fallback chain: Dirac → ResilientLLMClient → direct OpenRouter
- Config: `dirac-config.yaml` (ComplexityRouter + ContextManager + Validator)
- New files: `dirac-client.ts`, `dirac.module.ts`, `dirac-config.yaml`, `agent-response.schema.json`

### 2. Tambah Section Baru: `## 34. Room Awareness & Social Interaction`

**Lokasi:** Setelah §33 (Dirac AI).

Ini adalah fitur kunci yang membuat debat terasa hidup — agents saling aware dan bisa berinteraksi.

#### 34.1 Room Context

Setiap agent di debate room menerima **room snapshot** sebagai bagian dari system prompt:

```typescript
type RoomContext = {
  participants: Participant[];
  socialGraph: SocialRelation[];
  activeTopic: string;
  recentEvents: RoomEvent[];
};

type Participant = {
  id: string;
  name: string;        // "Skeptic", "CEO", "User"
  role: "user" | "agent";
  mode: "ally" | "neutral" | "opponent";
  tension: number;
  isThinking: boolean;  // sedang generate response
};

type SocialRelation = {
  source: string;       // agent name
  target: string;       // agent name atau "user"
  type: "ally" | "neutral" | "opponent";
  strength: number;     // -100 to +100
};

type RoomEvent = {
  type: "clash" | "ally_up" | "mention" | "coalition_forming" | "tension_spike";
  agents: string[];
  turn: number;
};
```

#### 34.2 Mention & Reply System

Agents bisa **mention** agent lain atau **reply** ke message tertentu:

```typescript
type AgentMessage = {
  role: string;
  message: string;
  replyTo?: string;          // message ID yang di-reply
  mentions?: string[];       // ["Skeptic", "CEO"]
  intent: "support" | "attack" | "question" | "neutral" | "pivot";
  targets: string[];         // siapa yang dituju
};
```

**Kapan agent mention/reply:**
| Trigger | Behavior |
|---------|----------|
| Ally agent makes strong point | Mention ally → "I agree with @Skeptic on that" |
| Opponent attacks ally | Reply to attack → defend ally |
| User's argument is weak | Multiple opponents mention user simultaneously |
| Coalition forming | Agents coordinate via mention chain |
| Agent disagrees with agent | "@CEO that's short-sighted, here's why..." |

#### 34.3 Simultaneous Thinking (Parallel Agent Response)

**Problem:** Di 1v3, kalau agent harus giliran satu-satu → terasa tidak realistik. Di debate asli, 2-3 orang bisa bereaksi bersamaan.

**Solution: Concurrent Agent Resolution**

```
User submits message
  ↓
Backend processes (tension/alignment update)
  ↓
Agent Selection (who should respond?):
  - Mentioned agents → priority respond
  - High tension agents → likely to react
  - Low tension allies → may stay silent
  ↓
Concurrent Generation (2 agents max simultaneously):
  ┌─────────────────┐  ┌─────────────────┐
  │ Agent A (Dirac) │  │ Agent B (Dirac) │
  │ → cheap model   │  │ → cheap model   │
  │ → validate      │  │ → validate      │
  └────────┬────────┘  └────────┬────────┘
           ↓                    ↓
  ┌────────────────────────────────────────┐
  │ Post-Processing (Collision Resolver)   │
  │ - Check if responses conflict          │
  │ - If clash: one attacks, one supports  │
  │ - Deduplicate similar arguments        │
  │ - Add mention/reply links              │
  └────────────────────────────────────────┘
           ↓
  Render: Agent A message → 0.5s delay → Agent B message
  (UI: staggered delivery, feels natural)
```

**Config:**
```typescript
type ConcurrentConfig = {
  maxSimultaneous: 2;          // max 2 agents thinking at once
  staggerDelay: [300, 1500];   // ms between concurrent messages
  collisionResolution: true;    // deduplicate conflicting responses
  mentionThreshold: 0.6;       // probability of mentioning another agent
};
```

**UI Behavior:**
- Multiple typing indicators: "Skeptic is thinking..." + "CEO is thinking..."
- Messages arrive staggered (not instant) — 300-1500ms apart
- If both mention same thing → merge into one message with "agreed"
- If they clash → UI shows mini clash animation between agents

#### 34.4 Room Event Types

| Event | Description | Trigger |
|-------|-------------|---------|
| `agent_mention` | Agent mentions another agent | "@Skeptic what do you think?" |
| `agent_reply` | Agent replies to specific message | Reply arrow in UI |
| `ally_forming` | Two agents starting to agree | Both alignment > 30 toward same target |
| `clash_between_agents` | Two agents argue with each other | Mention + opposing intent |
| `coalition_signal` | Agents coordinating against user | 2+ opponents mention user within 2 turns |
| `silent_agreement` | Agent agrees without speaking | Ally alignment bumps but no message |
| `intervention` | Agent interrupts another agent | High tension + aggressive persona |

#### 34.5 Social Graph Updates

Room events update social graph in real-time:

```typescript
function updateSocialGraph(event: RoomEvent, graph: SocialRelation[]) {
  switch (event.type) {
    case "agent_mention":
      // Positive mention → boost relation
      if (event.intent === "support") {
        boostRelation(event.source, event.target, +5);
      }
      // Negative mention (clash) → damage relation
      if (event.intent === "attack") {
        damageRelation(event.source, event.target, -8);
      }
      break;

    case "ally_forming":
      // Mutual ally boost
      boostRelation(event.agents[0], event.agents[1], +10);
      boostRelation(event.agents[1], event.agents[0], +10);
      break;

    case "coalition_signal":
      // Opponents coordinate
      event.agents.forEach(a => {
        damageRelation(a, "user", -5);
      });
      break;
  }
}
```

#### 34.6 Dirac Integration for Room Awareness

Dirac context builder injects room snapshot ke setiap agent call:

```yaml
# dirac-config.yaml — room context injection
context:
  strategy: hybrid
  max_tokens: 8000
  room_awareness:
    enabled: true
    inject_participants: true
    inject_social_graph: true
    inject_recent_events: true
    mention_probability: 0.6
    reply_probability: 0.4
```

Setiap agent LLM call mendapat tambahan di context:

```
ROOM CONTEXT:
- Participants: User (neutral), Skeptic (opponent, ⚔️🔥72), CEO (opponent, ⚔️🔥65), Supportive Friend (ally, 🤝🔥45)
- Last event: Skeptic attacked User's market sizing argument
- Social: Skeptic↔CEO share opponent alignment, Supportive Friend supports User

You MAY mention other participants by name using @name.
You MAY reply to specific arguments using [reply_to: agent_name].
```

### 3. Update Section §10 (Turn Order System)

**Tambahkan:** simultaneous turn behavior

```markdown
### Rules
- **1v1:** AI mulai → tanya klarifikasi
- **Multi-Agent:** random weighted, jika di-mention → priority
- **Skip Turn:** user bisa skip, AI lanjut
- **Simultaneous (1v3+):** max 2 agents can think concurrently, staggered delivery 300-1500ms
```

### 4. Update Section §3.3 (Debate Engine Output Format)

**Tambahkan:** mention & reply fields

```json
{
  "role": "Skeptic",
  "message": "@CEO that's short-sighted. The market is evolving.",
  "type": "attack",
  "strength": "high",
  "clash": true,
  "mentions": ["CEO"],
  "replyTo": "ceo-previous-message-id",
  "intent": "counter_agent"
}
```

### 5. Update Section §12 (API Design — WebSocket Events)

**Tambahkan event baru:**

```
room_update      { "event": "room_update", "data": { "participants": [], "socialGraph": [] } }
agent_thinking   { "event": "agent_thinking", "data": { "agents": ["Skeptic", "CEO"] } }
agent_mention    { "event": "agent_mention", "data": { "source": "Skeptic", "target": "CEO", "message": "..." } }
clash_agents     { "event": "clash_agents", "data": { "agent1": "Skeptic", "agent2": "CEO", "topic": "..." } }
```

### 6. Update Section §13 (Database Schema)

**Tambahkan tabel:**

```sql
-- Social relations between room participants
CREATE TABLE room_relations (
  debate_id UUID REFERENCES debates(id),
  source_agent_id UUID REFERENCES agents(id),
  target_agent_id UUID REFERENCES agents(id),  -- NULL for user
  relation_type VARCHAR(20),  -- 'ally', 'neutral', 'opponent'
  strength INT DEFAULT 0,     -- -100 to +100
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(debate_id, source_agent_id, target_agent_id)
);

-- Room events log
CREATE TABLE room_events (
  id UUID DEFAULT gen_random_uuid(),
  debate_id UUID REFERENCES debates(id),
  turn INT,
  event_type VARCHAR(30),  -- 'mention', 'reply', 'clash_agents', 'coalition_signal', etc.
  source_agent_id UUID REFERENCES agents(id),
  target_agent_id UUID REFERENCES agents(id),
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);
```

### 7. Update §31 (Tech Stack)

Tambahkan row:

```
| AI Orchestrator | Dirac AI (self-hosted) |
```

### 8. Update §32.10 (Main Loop)

Tambahkan step baru setelah step 6 (influence others):

```typescript
// 6b. Room awareness check
const roomResponse = await generateRoomAwareResponse(agent, session);
if (roomResponse.concurrentAgents.length > 0) {
  // Launch concurrent generation for additional agents
  const concurrentResults = await Promise.all(
    roomResponse.concurrentAgents.map(a => generateAgentResponse(a, session))
  );
  // Post-process: collision resolution, mention linking
  const processed = resolveCollisions([agent, ...concurrentResults], session);
  return processed;
}
```

---

## Files to Change

| File | Action | Description |
|------|--------|-------------|
| `/media/fiqi/WORK/projectsm/by-one-ayo/hermes.md` | **Modify** | Tambah Dirac + Room Awareness sections |
| `/media/fiqi/WORK/projectsm/by-one-ayo/CLAUDE.md` | **Modify** | Tambah §33 (Dirac), §34 (Room Awareness), update §3.3, §10, §12, §13, §31, §32.10 |

---

## Realism: Why This Works for 1v3

**Masalah:** Kalau 3 agents harus giliran satu-satu, debate terasa seperti interview, bukan debate.

**Solusi Room Awareness membuatnya realistik:**

1. **Simultaneous typing** — 2 agents bisa "think" bersamaan. UI menunjukkan 2 typing indicators.
2. **Staggered delivery** — Messages datang 300-1500ms apart, bukan instant. Ini mensimulasikan "orang bereaksi hampir bersamaan tapi satu duluan".
3. **Mention chain** — Agent A menyebut Agent B, Agent B merespons. Ini menciptakan ilusi percakapan organik.
4. **Silent agreement** — Tidak semua agent perlu bicara. Ally yang setuju bisa diam (silent_agreement event) sambil alignment naik.
5. **Collision resolution** — Jika 2 agents generate respons serupa, backend merge menjadi satu message dengan "Skeptic and CEO both agree that..."

**Contoh flow 1v3 yang realistik:**

```
User: "Aku mau buat app AI debate, ini scalable"

[UI: CEO 💭 thinking... | Skeptic 💭 thinking...]

CEO: "Scalable how? B2B or B2C? Market sizing dulu."
   (arrives at t+0ms)

Skeptic: "@CEO exactly — before we talk scale, @User belum jawab basic question: who's paying?"
   (arrives at t+800ms — staggered)

[Supportive Friend stays silent — silent_agreement, alignment +5]

User: "B2C, freemium model, target mahasiswa"

[UI: Skeptic 💭 thinking...]

Skeptic: "Mahasiswa... free users = no revenue. @CEO you see this right?"
   (mentions CEO, inviting coalition)

CEO: "@Skeptic spot on. Freemium conversion rate rata-rata 2-5%. Itu math-nya tidak closure."
   (clash_agents event — Skeptic and CEO coordinating)

[coalition_signal fired — 2 opponents attacking same point]
```

---

## Risks & Tradeoffs

| Risk | Severity | Mitigation |
|------|----------|------------|
| Concurrent LLM calls = 2x cost per turn | Medium | Dirac routes concurrent calls to cheap models (gpt-4o-mini) |
| UI complexity: staggered messages + typing indicators | Medium | Client-side queue system, max 2 simultaneous |
| Agents talking to each other too much, ignoring user | High | `maxSelfDiscussionTurns: 2` — force pivot back to user |
| Mention spam (every message mentions someone) | Low | Probability gate (0.6), cooldown per agent pair |
| Dirac adds latency to concurrent orchestration | Low | Self-hosted, <50ms overhead for routing |

---

## Open Questions

1. **Max concurrent agents?** Plan bilang 2. Apakah 3 juga perlu untuk mode 1v5+ nanti?
2. **Self-discussion limit?** Agent-agent saling ngobrol berapa turn max sebelum harus kembali ke user?
3. **Silent agreement threshold?** Berapa alignment minimum untuk agent memilih diam?
4. **Voice mode future?** Kalau nanti ada voice input, simultaneous agents jadi lebih realistik (2 orang ngomong bareng) — perlu planning sekarang?
