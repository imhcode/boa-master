# BY ONE AYO — CLAUDE.md

> AI Social-Emotional Debate Engine (Mobile)
> PRD v2+ — Source of Truth for Development

## Project Identity
- **Name:** BY ONE AYO
- **Tagline:** Train your thinking through AI debate
- **Platform:** Mobile (React Native / Expo)
- **Repo:** `/home/fiqi/PROJECTS SM/by-one-ayo`

---

## 1. Product Definition

BY ONE AYO adalah mobile app untuk simulasi debat AI multi-agent dengan:
- Dinamika sosial (ally vs opponent)
- Tekanan emosional (HR + tension)
- Interaksi cinematic (blur/clash)
- AI yang bisa menyerang, membela, dan berkoalisi

**Ini bukan:** AI chat, debat simulator biasa
**Ini adalah:** AI Social-Emotional Debate Engine

**Target Market:** General user, 17+, use case: thinking practice, ide validation, fun debate

---

## 2. Core Entity

### 2.1 User
- Input ide
- Melakukan aksi (counter, calm, defend, walk_out)

### 2.2 Agent (AI Persona)
```json
{
  "name": "Skeptic",
  "tension": 0,
  "alignment": 0,
  "trust_to_user": 50,
  "state": "neutral"
}
```

### 2.3 Debate Session
```json
{
  "id": "uuid",
  "idea": "string",
  "agents": [],
  "status": "active"
}
```

---

## 3. Core Systems

### 3.1 Persona System

Agent config template:
```json
{
  "name": "CEO",
  "aggressiveness": 0.8,
  "patience": 0.7,
  "influence_power": 0.9,
  "style": "strategic"
}
```

### 3.2 Persona Library (MVP: 20–30)

**Business:** CEO, Investor, Product Manager, Marketer
**Society:** Presiden, Aktivis, Guru, Petani
**Tech:** Developer, Hacker, AI Researcher
**Personality:** Skeptic, Optimist, Realist, Cynic
**Fun Layer:** Future You, Harsh Critic, Supportive Friend

CMS support: tambah/edit persona tanpa redeploy.

### 3.3 Debate Engine

**Rules WAJIB per turn:**
1. Understand idea
2. Acknowledge valid points
3. Criticize constructively
4. Suggest improvement

**Output Format:**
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

### 3.4 Tension System

| Range  | State    |
|--------|----------|
| 0–30   | calm     |
| 30–70  | engaged  |
| 70–100 | heated   |

**Update Formula:**
```
tension += event_impact * aggressiveness
tension -= decay
```

**Event Impact:**
| Event         | Value |
|---------------|-------|
| attacked      | +15   |
| ignored       | +10   |
| validated     | -8    |
| win clash     | -5    |

### 3.5 Auto Attack System (AAT)

| Property  | Value   |
|-----------|---------|
| Trigger   | tension >= 85 |
| Telegraph | ya, sebelum attack |
| Cooldown  | per agent: 10s, global: 3s |
| Behavior  | serang tanpa giliran, user bisa counter |

### 3.6 Heart Rate System (Simulated)

**Input:** typing speed, hesitation, correction

| HR       | State |
|----------|-------|
| <90      | normal |
| 90–110   | engaged |
| >110     | high |

### 3.7 Action System

| Action    | Effect                    |
|-----------|---------------------------|
| counter   | serang balik              |
| defend    | reduce damage             |
| calm      | turunkan HR               |
| walk_out  | end debate                |

### 3.8 Influence & Alliance System (IAS)

**Alignment:** range -100 → +100

| Alignment   | State     |
|-------------|-----------|
| >40         | Ally      |
| -40 to 40   | Neutral   |
| <-40        | Opponent  |

**Update Alignment:**
| Event                    | Impact |
|--------------------------|--------|
| user argumen kuat        | +10    |
| user salah logika        | -12    |
| agent diserang           | -15    |
| agent diakui             | +8     |

**Trust:** 0–100 — menentukan seberapa mudah agent dipengaruhi user

### 3.9 Agent Influence

**A. User → Agent:** argumen kuat → ally
**B. Agent → Agent:**
- Persuasion: Agent A mempengaruhi Agent B
- Coalition: if 2 agent alignment < -50 → coalition attack

### 3.10 Coalition System

| Property  | Value                    |
|-----------|--------------------------|
| Trigger   | 2+ agents alignment < -50 |
| Behavior  | serangan beruntun, tekanan tinggi ke user |

---

## 4. Scoring & Progression

### Score Components
| Metric       | Weight |
|--------------|--------|
| logic        | 40%    |
| defense      | 30%    |
| consistency  | 30%    |

### Rewards
- XP per debate
- Bonus: survive coalition, convert agent → ally

### Leaderboard (Global Weekly)
- Avg score
- Longest survive
- Most ally created

---

## 5. Debate End Condition

### End Rules
| Type             | Condition                          |
|------------------|------------------------------------|
| Turn Limit       | 8–12 turns (default)               |
| Time Limit       | Optional 3–5 menit                 |
| Walk Out         | User exit                          |
| All Allies       | Semua agent jadi ally              |
| Coalition Overwhelm | Coalition attack win             |

### Result Output
```json
{
  "logic_score": 72,
  "consistency": 65,
  "pressure_handling": 80
}
```

Plus:
- 🧠 Insight: strongest argument, weakest argument, emotional spike
- 🎬 Highlight: 1–2 clash terbaik

---

## 6. Animation System

| Type         | Spec                    |
|--------------|-------------------------|
| Chat         | slide left/right, 300ms |
| Clash        | blur 8–12px, 800ms      |
| Auto Attack  | telegraph → blur → impact text |

---

## 7. UI Structure

```
┌──────────────────────────────────┐
│ Top Bar                          │
│ [CEO 🤝🔥60] [Skeptic ⚔️🔥88⚡️] │
├──────────────────────────────────┤
│ Middle                           │
│ Chat messages                    │
│ (clash animations)               │
├──────────────────────────────────┤
│ Bottom                           │
│ [Counter] [Defend] [Calm] [Walk] │
└──────────────────────────────────┘
```

**Typing Indicator:** "Skeptic is thinking…" + animated dots
**Streaming:** WAJIB — chunk response

---

## 8. Onboarding Flow

### Step 0 — Splash (1.5s)
Logo + tagline: "Train your thinking through AI debate"

### Step 1 — Quick Intro (3 screen swipe)
- "Debat dengan berbagai perspektif"
- "AI bisa menyerang, membela, bahkan berkoalisi"
- "Perhatikan tension & emosi"
- 👉 Tombol: **Start First Debate**

### Step 2 — Guided First Input
- Auto-fill: "Aku punya ide aplikasi baru…"
- Persona default: Skeptic, CEO

### Step 3 — First Debate (Guided)
- Highlight UI: 🔥 tension, 🤝 alignment
- Tooltip: "Perhatikan reaksi mereka"

### Step 4 — First Clash Moment
- Paksa 1 clash muncul (scripted ringan)

### Step 5 — End + Insight
- Tampilkan: "Ini adalah titik lemah ide kamu"

---

## 9. Tutorial System
- Overlay tooltip (1st session only)
- Hint muncul saat: tension tinggi, clash terjadi

---

## 10. Turn Order System

### Rules
- **1v1:** AI mulai → tanya klarifikasi
- **Multi-Agent:** random weighted, jika di-mention → priority
- **Skip Turn:** user bisa skip, AI lanjut
- **Simultaneous (1v3+):** max 2 agents can think concurrently, staggered delivery 300-1500ms

---

## 11. Message Rules

### Agent
- Max: 2–4 kalimat
- Style: short, punchy

### User
- Text only (MVP)
- Future: voice input

---

## 12. API Design

### REST
```
POST /debate/start
{
  "idea": "string",
  "agents": ["CEO", "Skeptic"]
}
```

### WebSocket Events
```
turn             { "event": "turn", "data": {} }
tension_update   { "event": "tension_update" }
alignment_update { "event": "alignment_update" }
auto_attack      { "event": "auto_attack" }
coalition        { "event": "coalition" }
room_update      { "event": "room_update", "data": { "participants": [], "socialGraph": [] } }
agent_thinking   { "event": "agent_thinking", "data": { "agents": ["Skeptic", "CEO"] } }
agent_mention    { "event": "agent_mention", "data": { "source": "Skeptic", "target": "CEO", "message": "..." } }
clash_agents     { "event": "clash_agents", "data": { "agent1": "Skeptic", "agent2": "CEO", "topic": "..." } }
```

---

## 13. Database Schema

### debates
| Column    | Type     |
|-----------|----------|
| id        | uuid     |
| idea      | text     |
| agents    | jsonb    |
| created_at| timestamp|

### agents (per debate)
| Column    | Type   |
|-----------|--------|
| id        | uuid   |
| name      | text   |
| config    | jsonb  |

### turns
| Column    | Type   |
|-----------|--------|
| id        | uuid   |
| debate_id | uuid FK|
| role      | text   |
| message   | text   |
| type      | text   |
| strength  | text   |
| clash     | boolean|

### tensions
| Column    | Type   |
|-----------|--------|
| agent_id  | uuid FK|
| value     | int    |

### alignments
| Column    | Type   |
|-----------|--------|
| agent_id  | uuid FK|
| value     | int    |

### scores
| Column    | Type   |
|-----------|--------|
| debate_id | uuid FK|
| logic     | int    |
| defense   | int    |
| consistency | int  |
| xp        | int    |

### room_relations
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
```

### room_events
```sql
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

---

## 14. Realtime Flow

```
User input
  → debounce 1.2s idle
  → generate turn (streaming)
  → update tension
  → update alignment
  → check auto attack
  → check coalition
  → stream ke client
  → trigger animation
```

---

## 15. Error Handling & Edge Cases

### LLM Fallback (3-layer)
1. Primary model
2. Fallback model 1
3. Fallback model 2

Platform: OpenRouter

### Timeouts
- LLM > 5s → fallback model
- LLM > 10s → show retry UI

### Inactive User
- 15s idle → hint
- 30s idle → auto continue AI

### WebSocket Disconnect
- Auto reconnect
- Restore state dari cache
- Replay missed events

---

## 16. Prompt Architecture (CRITICAL)

### System Prompt Base
```
You are [ROLE]

State:
- tension: {value}
- alignment: {value}
- trust: {value}

Behavior:
- follow personality
- adapt to tension
- adapt to alignment

Rules:
- understand
- acknowledge
- critique
- suggest
```

### Context Window
- Last 6–10 turns
- Summary memory

---

## 17. History & Replay
- Save semua debat
- Replay mode: animasi sederhana, auto-play
- Export: score card (MVP), video (Phase 2)

---

## 18. Auth System
- **Guest mode:** coba tanpa login
- **Login:** save history ke server (PostgreSQL)

---

## 19. Rate Limiting

| Plan     | Limit            |
|----------|------------------|
| Free     | 5 debate / hari  |
| Premium  | Unlimited        |

**Cost Guard:** max 100K–200K token per session

---

## 20. Offline Handling
- Require internet (MVP)
- Queue action jika reconnect

---

## 21. Caching

**Client:** persona cache, debate state
**Server:** response cache (short TTL)

---

## 22. Sound Design

| Event          | Sound        |
|----------------|--------------|
| Clash          | impact sound |
| Auto attack    | alert sound  |
| Tension spike  | tension rise |

Toggle ON/OFF di settings.

---

## 23. Theme
- **Default:** Dark (cinematic)
- **Support:** Light mode

---

## 24. Accessibility
- Dynamic font size
- High contrast mode
- Screen reader labels

---

## 25. Monitoring & Observability

**Error Tracking:** Sentry (free tier) / Logtail / self-hosted ELK
**Analytics:** PostHog (free tier)
**Metrics:** LLM latency, WS stability, crash rate

---

## 26. A/B Testing
Configurable via CMS:
- Tension decay rate
- Alignment impact values
- Auto attack threshold

---

## 27. Monetization (Freemium)

| Feature         | Free    | Premium |
|-----------------|---------|---------|
| Debate/hari     | 5       | ∞       |
| Persona         | Basic   | All     |
| Export video    | ❌      | ✅      |
| Leaderboard     | ✅      | ✅      |

---

## 28. Metrics
- Avg session time
- Clash rate
- Auto attack rate
- Alliance shift rate
- Share rate

---

## 29. MVP Scope

| Priority | Feature                                              |
|----------|------------------------------------------------------|
| MUST     | 1v1, persona (20-30), tension, auto attack, alignment basic, scoring, onboarding, streaming, typing indicator, LLM fallback |
| SHOULD   | multi-agent, coalition, history/replay, leaderboard, tutorial hints, sound design, auth system |
| LATER    | video export, real HR device, voice input, light theme, CMS admin panel |

---

## 30. Constraints
- FPS ≥ 60
- Latency < 2s
- LLM timeout: 5s fallback, 10s retry UI
- WebSocket stable with auto-reconnect
- Max token/session: 100K–200K

---

## 31. Tech Stack

| Layer      | Tech                        |
|------------|-----------------------------|
| Frontend   | React Native (Expo)         |
| State      | Zustand                     |
| Animation  | Reanimated                  |
| Backend    | Node.js / FastAPI           |
| Realtime   | WebSocket (Socket.IO / ws)  |
| Database   | PostgreSQL                  |
| AI         | LLM via OpenRouter          |
| AI Orchestrator | Dirac AI (self-hosted) |
| Monitoring | Sentry + PostHog            |

---

## 32. State Machine Implementation

> Emergent Behavior Engine — production-ready logic, translatable to code (NestJS / Flutter)

### 32.1 Entity States

**Agent State:**
```typescript
type AgentState = {
  tension: number;        // 0–100
  alignment: number;      // -100 → +100
  trust: number;          // 0–100
  mode: "ally" | "neutral" | "opponent";
  cooldowns: {
    autoAttackUntil: number;
  };
};
```

**User State:**
```typescript
type UserState = {
  hr: number;             // simulated heart rate
  hrState: "normal" | "engaged" | "high";
  lastInputAt: number;
};
```

**Session State:**
```typescript
type SessionState = {
  turn: number;
  activeAgent: string | null;
  phase: "idle" | "agent_turn" | "user_turn" | "clash" | "end";
};
```

### 32.2 Global Flow

```
START
  → INIT AGENTS
  → AGENT TURN
  → UPDATE STATES
  → CHECK AUTO ATTACK
  → USER TURN
  → UPDATE HR
  → APPLY ACTION
  → LOOP
  → END CONDITION
```

### 32.3 Tension State Machine

**State Transition:**
```
CALM (0–30) → ENGAGED (30–70) → HEATED (70–100)
```

**Update Function:**
```typescript
function updateTension(agent, event) {
  const impactMap = {
    attacked: +15,
    ignored: +10,
    validated: -8,
    win: -5,
  };

  const base = impactMap[event.type] || 0;
  const delta = base * agent.aggressiveness;

  agent.tension = clamp(agent.tension + delta, 0, 100);

  // decay
  agent.tension -= 3;

  return agent;
}
```

**Visual Trigger:**
```typescript
if (agent.tension >= 70) {
  triggerClashVisual();
}
```

### 32.4 Alignment State Machine

**Transition:**
```
ALLY (>40) ← NEUTRAL (-40 → 40) → OPPONENT (< -40)
```

**Update Function:**
```typescript
function updateAlignment(agent, event) {
  const impactMap = {
    strong_argument: +10,
    weak_argument: -12,
    attacked: -15,
    validated: +8,
  };

  const delta = impactMap[event.type] * agent.influence_bias;

  agent.alignment = clamp(agent.alignment + delta, -100, 100);

  // update mode
  if (agent.alignment > 40) agent.mode = "ally";
  else if (agent.alignment < -40) agent.mode = "opponent";
  else agent.mode = "neutral";

  return agent;
}
```

### 32.5 Heart Rate State Machine (User)

**Transition:**
```
NORMAL (<90) → ENGAGED (90–110) → HIGH (>110)
```

**Update Function:**
```typescript
function updateHR(user, inputMetrics) {
  let delta = 0;

  if (inputMetrics.fastTyping) delta += 5;
  if (inputMetrics.longPause) delta += 8;
  if (inputMetrics.corrections) delta += 6;

  user.hr = clamp(user.hr + delta - 3, 70, 140);

  if (user.hr > 110) user.hrState = "high";
  else if (user.hr > 90) user.hrState = "engaged";
  else user.hrState = "normal";

  return user;
}
```

### 32.6 Auto Attack State Machine — "Boss Moment"

> ⚠️ This is NOT a frequent mechanic. Auto Attack is a **rare, dramatic event**
> that should happen at most 1-2x per debate. When it triggers, it MUST feel
> special — like a boss fight moment in a game.

**Design Philosophy:**
- Frequency: extremely rare (1-2x per entire debate)
- Impact: massive — screen shake, dramatic pause, full-screen visual
- Player reaction: "oh shit" moment, not "another attack"

**Trigger Conditions (ALL must be true):**
```typescript
function canAutoAttack(agent, user, session, now) {
  // HARD REQUIREMENTS — all must be true
  const tensionCritical = agent.tension >= 95;       // near max
  const trustBroken = agent.trust_to_user < 30;       // agent doesn't trust user
  const userWeak = user.lastArgumentStrength === "weak"; // user just failed
  const cooldownReady = now > agent.cooldowns.autoAttackUntil;

  // FREQUENCY LIMITS
  const agentNotUsedAttack = !agent.hasUsedAutoAttack; // max 1x per agent
  const sessionNotMaxed = session.autoAttackCount < 2;  // max 2x per debate

  return (
    tensionCritical &&
    trustBroken &&
    userWeak &&
    cooldownReady &&
    agentNotUsedAttack &&
    sessionNotMaxed
  );
}
```

**Pre-Attack Telegraph (3 seconds):**
```typescript
function telegraphAutoAttack(agent) {
  return {
    event: "auto_attack_telegraph",
    agent: agent.name,
    phase: "dramatic_pause",
    duration: 3000,
    // UI instructions
    effects: [
      "freeze_chat",           // no scrolling, no input
      "heartbeat_accelerate",  // HR sound ramps up
      "tension_bar_pulse",     // tension bar glows red
      "agent_glow",            // agent avatar intensifies
    ],
    countdown: true,           // show 3... 2... 1...
  };
}
```

**Execution (the impact):**
```typescript
function triggerAutoAttack(agent, session) {
  agent.hasUsedAutoAttack = true;
  agent.cooldowns.autoAttackUntil = Date.now() + 30000; // 30s cooldown
  session.autoAttackCount += 1;
  session.phase = "clash";

  return {
    event: "auto_attack",
    agent: agent.name,
    type: "devastating_strike",   // not just "logic_strike"
    strength: "critical",
    // UI instructions
    effects: [
      "screen_shake",            // device vibration + visual shake
      "full_blur",               // blur 15–20px (heavier than normal clash)
      "full_screen_impact",      // message appears full-screen, not in chat
      "agent_stand_up",          // agent visual shifts to "standing" pose
      "flash_red",               // brief red flash overlay
      "impact_sound_special",    // unique sound, not normal clash sound
    ],
    duration: 5000,              // 5 second aftermath before normal flow
    message: generateDevastatingMessage(agent), // LLM generates crushing critique
  };
}
```

**Aftermath (recovery phase):**
```typescript
function autoAttackAftermath(agent, session) {
  // tension drops slightly after releasing
  agent.tension = Math.max(agent.tension - 15, 70);

  // brief immunity for user
  session.userImmunityUntil = Date.now() + 5000;

  return {
    event: "auto_attack_aftermath",
    effects: [
      "slow_unblur",             // blur fades over 2s
      "hr_decelerate",           // heartbeat sound slows down
      "resume_chat",             // re-enable input
    ],
  };
}
```

**Types of Auto Attack:**
| Type                  | Condition                            | Flavor                         |
|-----------------------|--------------------------------------|--------------------------------|
| `logic_nuke`          | User made factual error              | "Everything you said is wrong" |
| `reality_check`       | User ignoring warnings               | "You're not listening"         |
| `emotional_strike`    | Agent trust completely broken        | "I can't take you seriously"  |
| `coalition_ultimatum` | 3+ agents aligned against user      | "We all agree — this won't work" |

**State → UI Mapping (Auto Attack):**
| Phase           | UI                                  |
|-----------------|-------------------------------------|
| Telegraph       | Freeze, heartbeat, glow, countdown  |
| Impact          | Full-screen, shake, blur, red flash |
| Aftermath       | Slow recovery, fade back to normal  |
| Used indicator  | Agent avatar gets permanent ⚡ mark  |

### 32.6b Auto Attack — "Last Stand" (Premium Exclusive)

> 🔒 PREMIUM ONLY FEATURE
> The ultimate dramatic moment — a lone opponent agent, cornered 1v2, goes berserk.
> This is the rarest event in the entire game. When it triggers, the user WILL remember it.

**Concept:**
When an agent is the **last opponent standing** against user + ally (1v2 mode),
and the agent has been pushed to absolute limits, it unleashes a devastating
"Last Stand" — a multi-phase attack that shakes the entire debate.

**Trigger Conditions (ALL must be true):**
```typescript
function canLastStand(agents, user, session, now) {
  // PREMIUM CHECK
  if (!session.user.isPremium) return false;

  // 1v2 MODE: exactly 1 opponent, at least 1 ally
  const opponents = agents.filter(a => a.mode === "opponent");
  const allies = agents.filter(a => a.mode === "ally");
  if (opponents.length !== 1 || allies.length < 1) return false;

  const lastOpponent = opponents[0];

  // LAST OPPONENT CONDITIONS — must be completely cornered
  const tensionMaxed = lastOpponent.tension >= 98;        // virtually maxed
  const trustDestroyed = lastOpponent.trust_to_user < 15;  // zero trust
  const alignmentRockBottom = lastOpponent.alignment <= -90; // deep opponent
  const notUsedLastStand = !lastOpponent.hasUsedLastStand;   // once per agent

  // USER CONDITION — user must be feeling the pressure
  const userStressed = user.hrState === "high" && user.hr >= 105;

  // COOLDOWN
  const cooldownReady = now > session.lastStandCooldownUntil;

  return (
    tensionMaxed &&
    trustDestroyed &&
    alignmentRockBottom &&
    userStressed &&
    notUsedLastStand &&
    cooldownReady
  );
}
```

**Phase 1 — The Silence (4 seconds):**
```typescript
function lastStandPhase1_Silence(agent) {
  return {
    event: "last_stand_silence",
    phase: "the_silence",
    duration: 4000,
    effects: [
      "all_agents_stop",         // ALL agents go quiet — unnatural silence
      "chat_dim",                // chat area dims to 30% opacity
      "last_opponent_glow",      // opponent avatar pulses with dark red aura
      "heartbeat_slow",          // HR sound slows to a crawl (tension builder)
      "vibration_pattern",       // subtle low-frequency vibration builds up
      "text_fade": "\"...silence...\"", // brief on-screen text
    ],
    countdown: false,            // no countdown — just silence and dread
  };
}
```

**Phase 2 — The Stand (2 seconds):**
```typescript
function lastStandPhase2_TheStand(agent) {
  return {
    event: "last_stand_the_stand",
    phase: "the_stand",
    duration: 2000,
    effects: [
      "opponent_stands_up",      // opponent visual shifts to "standing" — larger
      "screen_darken",           // everything except opponent dims
      "red_vignette",            // red edges creep in from screen borders
      "single_drum_beat",        // one deep bass hit
      "allies_retreat_visual",   // ally agents visually "step back"
    ],
  };
}
```

**Phase 3 — The Eruption (the attack):**
```typescript
function lastStandPhase3_Eruption(agent, session) {
  agent.hasUsedLastStand = true;
  session.lastStandCooldownUntil = Date.now() + 60000; // 1 min cooldown
  session.phase = "last_stand";

  return {
    event: "last_stand_eruption",
    phase: "eruption",
    agent: agent.name,
    type: "last_stand",
    strength: "devastating",
    duration: 6000,
    effects: [
      "screen_shake_heavy",      // violent shake — device vibration + visual
      "full_red_flash",          // entire screen flashes red
      "opponent_full_screen",    // opponent takes over full screen
      "text_rain",               // devastating words rain down briefly
      "impact_sound_ultimate",   // unique heavy impact sound
      "allies_stunned",          // ally agents show "stunned" state
      "user_hr_spike",           // simulated HR jumps to 130+
    ],
    message: generateLastStandMessage(agent), // LLM: agent's desperate, powerful final argument
    // This message is LONGER and MORE devastating than normal auto attack
    // 4-6 sentences of crushing critique
  };
}
```

**Phase 4 — The Dust (aftermath, 5 seconds):**
```typescript
function lastStandPhase4_Dust(agent, session) {
  // After last stand, tension resets partially
  agent.tension = Math.max(agent.tension - 30, 60);

  // User gets brief protection
  session.userImmunityUntil = Date.now() + 8000;

  // Allies "recover" and can respond
  session.allyResponseEnabled = true;

  return {
    event: "last_stand_dust",
    phase: "dust",
    duration: 5000,
    effects: [
      "slow_brighten",           // screen slowly returns to normal
      "dust_particles",          // subtle particle effect (like dust settling)
      "opponent_exhausted",      // opponent shows "exhausted" state — smaller
      "allies_recover",          // ally agents visually "shake off" stun
      "whisper_sound",           // quiet ambient sound
      "enable_counter_button",   // special "COUNTER" button appears — glowing
    ],
    special_action: {
      name: "ultimate_counter",
      description: "User gets ONE chance to counter with ally support",
      duration: 8000,            // 8 second window to counter
      bonus: "If countered, opponent alignment jumps +25 (huge swing)",
      penalty: "If missed, opponent recovers and debate continues 1v2",
    },
  };
}
```

**Last Stand Types:**
| Type                  | Flavor                                           |
|-----------------------|--------------------------------------------------|
| `broken_trust_rant`   | "I gave you chances. You wasted every single one." |
| `fact_barrage`        | Rapid-fire takedown of every claim user made      |
| `emotional_nuke`      | Personal-level critique that cuts deep            |
| `the_question`        | One devastating question that user can't answer   |
| `walk_away_threat`    | "If you can't defend this, I'm done."             |

**Post Last Stand Outcomes:**
```typescript
type LastStandOutcome =
  | "user_counters"      // user + ally counter → opponent alignment +25
  | "user_ignores"       // user does nothing → opponent stays opponent
  | "agent_walks_out"    // agent leaves debate (rare, if user ignores + trust 0)
  | "mutual_respect"     // if user counters well → opponent softens (special)
```

**Reward (if user counters successfully):**
- Triple XP bonus
- "Survived Last Stand" badge
- Achievement unlock: "The Comeback"

**State → UI Mapping (Last Stand):**
| Phase      | UI                                               |
|------------|--------------------------------------------------|
| Silence    | Everything dims, one opponent glows, silence     |
| The Stand  | Opponent enlarges, red vignette, allies retreat  |
| Eruption   | Full-screen opponent, red flash, shake, text rain |
| Dust       | Slow recovery, glowing counter button, particles |
| Success    | Gold flash, XP popup, badge unlock animation    |
| Fail       | Opponent stays, "..." text, debate continues     |

**Premium Gate (Enforcement):**
```typescript
function enforcePremiumGate(user, session) {
  // Client-side: hide last stand UI elements for free users
  // Server-side: canLastStand() checks isPremium flag
  // Free users see normal debate flow — last stand simply never triggers
  // This creates a "wow" moment when they upgrade and first experience it
}
```

### 32.7 Influence / Alliance State Machine

**Agent → Agent Influence:**
```typescript
function influenceAgent(source, target) {
  const power = source.influence_power;
  const delta = power * (source.mode === "ally" ? +8 : -8);
  target.alignment = clamp(target.alignment + delta, -100, 100);
  return target;
}
```

**Coalition Trigger:**
```typescript
function checkCoalition(agents) {
  const opponents = agents.filter(a => a.alignment < -50);

  if (opponents.length >= 2) {
    return {
      event: "coalition",
      agents: opponents.map(a => a.name),
    };
  }
}
```

### 32.8 User Action State Machine

```typescript
// ⚔️ Counter
function counterAttack(user, agent) {
  agent.tension -= 10;
  user.hr += 5;
}

// 🛡 Defend
function defend(user) {
  user.hr -= 5;
}

// 🧘 Calm
function calm(user) {
  user.hr -= 10;
}

// 🚪 Walk Out
function walkOut(session) {
  session.phase = "end";
}
```

### 32.9 Turn Order State Machine

```typescript
function getNextAgent(agents, context) {
  // mention priority
  const mentioned = agents.find(
    a => context.mentions.includes(a.name)
  );
  if (mentioned) return mentioned;

  // weighted random by tension
  return weightedRandom(agents, a => a.tension + 1);
}
```

### 32.10 Main Loop (Core Engine)

```typescript
function processTurn(session, agents, user, input) {
  // 1. update HR
  user = updateHR(user, input.metrics);

  // 2. agent turn
  const agent = getNextAgent(agents, input.context);

  // 3. generate response (LLM)

  // 4. update tension
  updateTension(agent, input.event);

  // 5. update alignment
  updateAlignment(agent, input.event);

  // 6. influence others
  agents.forEach(a => {
    if (a.name !== agent.name) influenceAgent(agent, a);
  });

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

  // 7. check auto attack
  if (canAutoAttack(agent, Date.now())) {
    return triggerAutoAttack(agent, session);
  }

  // 8. check coalition
  const coalition = checkCoalition(agents);
  if (coalition) return coalition;

  return agent;
}
```

### 32.11 Edge Conditions

```typescript
// 🧠 Prevent Chaos
if (tooManyAutoAttacks()) block();

// ⚖️ Balance
ensureAtLeastOneNeutralAgent();

// ⏱️ Timeout
if (noUserInput > 30s) autoContinue();
```

### 32.12 State → UI Mapping

| State              | UI               |
|--------------------|------------------|
| tension high       | 🔥 bar merah     |
| alignment ally     | 🤝               |
| alignment opponent | ⚔️               |
| auto attack        | 🌫 blur          |
| HR high            | ❤️ merah         |

---

## 33. Dirac AI Orchestrator Layer

> Self-hosted AI middleware for intelligent LLM routing, context management, and output validation.

### Architecture

Dirac AI runs as a self-hosted Docker container (port 8000) with an OpenAI-compatible API endpoint.

**Adapter Pattern:**
```typescript
// DiracLLMClient implements LLMClient interface
class DiracLLMClient implements LLMClient {
  async generate(prompt: string, options: GenerateOptions): Promise<AgentResponse> {
    // Route to Dirac API
    const response = await fetch('http://dirac:8000/v1/chat/completions', { ... });
    return validateAgentResponse(response);
  }
}
```

**Fallback Chain:** Dirac → ResilientLLMClient → direct OpenRouter

### ComplexityRouter

Auto-routes prompts based on complexity scoring:

| Debate Phase | Model | Reason |
|--------------|-------|--------|
| Opening | gpt-4o-mini | Low complexity, simple questions |
| Mid-game / Clash | gpt-4o | Complex arguments, counter-attacks |
| Last Stand / Coalition | gpt-4o (best) | Maximum quality for dramatic moments |

**Routing logic:**
```typescript
function routePrompt(prompt: Prompt, session: Session): ModelConfig {
  if (session.phase === 'last_stand' || session.phase === 'coalition') {
    return { model: 'gpt-4o', priority: 'high' };
  }
  if (session.turn > 6 || session.hasClash) {
    return { model: 'gpt-4o', priority: 'medium' };
  }
  return { model: 'gpt-4o-mini', priority: 'low' };
}
```

### Context Management Strategy

**HybridStrategy:** Summarization + Sliding Window

```typescript
const contextConfig = {
  strategy: 'hybrid',
  maxTokens: 8000,
  slidingWindow: 6,          // last 6 turns always in context
  summarizeAfter: 10,         // summarize turns older than 10
  compressThreshold: 0.7,     // compress when context > 70% of max
};
```

### Output Validation

Zod schema validation for every agent response:

```typescript
const AgentResponseSchema = z.object({
  role: z.string(),
  message: z.string().max(500),
  type: z.enum(['attack', 'support', 'question', 'neutral', 'pivot']),
  strength: z.enum(['low', 'medium', 'high', 'critical']),
  clash: z.boolean(),
  mentions: z.array(z.string()).optional(),
  replyTo: z.string().optional(),
  intent: z.enum(['support', 'attack', 'question', 'neutral', 'pivot', 'counter_agent']).optional(),
});
```

### Config File

`dirac-config.yaml`:
```yaml
router:
  simple_model: gpt-4o-mini
  complex_model: gpt-4o
  clash_model: gpt-4o

context:
  strategy: hybrid
  max_tokens: 8000
  sliding_window: 6
  summarize_after: 10

validator:
  schema: ./agent-response.schema.json
  strict: true
  retry_on_fail: true

server:
  port: 8000
  host: 0.0.0.0
```

### New Files

| File | Purpose |
|------|---------|
| `dirac-client.ts` | DiracLLMClient adapter (implements LLMClient) |
| `dirac.module.ts` | NestJS module registration |
| `dirac-config.yaml` | ComplexityRouter + ContextManager + Validator config |
| `agent-response.schema.json` | Zod-compatible JSON schema for AgentResponse |

---

## 34. Room Awareness & Social Interaction

> Fitur kunci yang membuat debat terasa hidup — agents saling aware dan bisa berinteraksi.

### 34.1 Room Context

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

### 34.2 Mention & Reply System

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

### 34.3 Simultaneous Thinking (Parallel Agent Response)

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

### 34.4 Room Event Types

| Event | Description | Trigger |
|-------|-------------|---------|
| `agent_mention` | Agent mentions another agent | "@Skeptic what do you think?" |
| `agent_reply` | Agent replies to specific message | Reply arrow in UI |
| `ally_forming` | Two agents starting to agree | Both alignment > 30 toward same target |
| `clash_between_agents` | Two agents argue with each other | Mention + opposing intent |
| `coalition_signal` | Agents coordinating against user | 2+ opponents mention user within 2 turns |
| `silent_agreement` | Agent agrees without speaking | Ally alignment bumps but no message |
| `intervention` | Agent interrupts another agent | High tension + aggressive persona |

### 34.5 Social Graph Updates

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

### 34.6 Dirac Integration for Room Awareness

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

---

## Development Guidelines

- Bahasa komentar: English
- Commit message: conventional commits
- Branch: feature/ prefix
- Test: Jest (backend), React Native Testing Library (frontend)
- Linter: ESLint + Prettier
