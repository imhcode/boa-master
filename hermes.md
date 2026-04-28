# BY ONE AYO — Hermes Context

> AI Social-Emotional Debate Engine (Mobile)

## Project Overview
- **Type:** Mobile app (React Native)
- **Repo:** `/home/fiqi/PROJECTS SM/by-one-ayo`
- **Status:** Pre-development (PRD phase)
- **Remote:** TBD (GitLab)
- **Working Dir:** `/media/fiqi/WORK/projectsm/by-one-ayo`

## What This Is
Mobile app simulasi debat AI multi-agent dengan dinamika sosial, tekanan emosional, dan interaksi cinematic. Bukan chat AI biasa — ini **AI Social-Emotional Debate Engine**.

## Hermes Role in This Project
- **Planning & Architecture** — system design, API contract, data model
- **PRD & Documentation** — hermes.md, CLAUDE.md, spec updates
- **Orchestration** — coordinate Claude Code for implementation
- **QA & Review** — test planning, code review coordination
- **DevOps** — deployment pipeline, CI/CD setup

## DO NOT
- Write production code directly (delegate to Claude Code via ACP)
- Modify source files unless explicitly asked

## Architecture Summary

### Core Systems
1. **Persona System** — 20-30 persona (Business, Society, Tech, Personality, Fun)
2. **Debate Engine** — turn-based with rules: understand → acknowledge → criticize → suggest
3. **Tension System** — 0–100, states: calm/engaged/heated, decay formula
4. **Auto Attack System (AAT)** — triggers at tension ≥ 85, telegraph + blur + impact
5. **Heart Rate System** — simulated HR based on typing speed, hesitation, correction
6. **Action System** — user actions: counter, defend, calm, walk_out
7. **Influence & Alliance System (IAS)** — alignment -100 to +100, trust 0–100
8. **Coalition System** — 2+ agents with alignment < -50 trigger coalition attack
9. **Scoring System** — logic 40%, defense 30%, consistency 30%
10. **Prompt Architecture** — base prompt + state injection + context window (6-10 turns)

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

### Tech Stack
- **Frontend:** React Native (Expo), Zustand, Reanimated
- **Backend:** Node.js / FastAPI (Python)
- **Realtime:** WebSocket (Socket.IO / ws)
- **Database:** PostgreSQL
- **AI:** LLM via OpenRouter (3-layer fallback)
- **AI Orchestrator:** Dirac AI (self-hosted)
- **Monitoring:** Sentry, PostHog

### Onboarding Flow
Splash (1.5s) → Quick Intro (3 swipe) → Guided First Input → First Debate (guided with tooltips) → First Clash (scripted) → End + Insight

### Debate End Condition
- Turn limit: 8–12 turns
- Time limit: optional 3–5 min
- Early end: walk_out, all allies, coalition overwhelm
- Output: score (logic/consistency/pressure_handling) + insight + highlight clash

### MVP Scope
- **MUST:** 1v1, persona, tension, auto attack, alignment basic, scoring, onboarding, streaming, typing indicator
- **SHOULD:** multi-agent, coalition, history/replay, leaderboard, tutorial hints, sound design
- **LATER:** video export, real HR device, voice input, light theme

### Business Model
- **Free:** 5 debate/hari, basic persona
- **Premium:** unlimited, premium persona, export video
- **Target:** general user, 17+, thinking practice + ide validation

### Constraints
- FPS ≥ 60
- Latency < 2s
- LLM timeout: 5s fallback, 10s retry UI
- WebSocket stable with auto-reconnect
- Max token/session: 100K–200K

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

### State Machine
- Section 32 in CLAUDE.md — full implementation with TypeScript types
- Covers: Tension, Alignment, HR, Auto Attack, Influence, Coalition, Turn Order
- Core engine: `processTurn()` main loop with 8-step pipeline
- Edge conditions: chaos prevention, balance guard, timeout auto-continue
- All functions production-ready, translatable to NestJS / Flutter

## Key Files
- `CLAUDE.md` — Claude Code development context (full PRD)
- `hermes.md` — this file

## Notes
- Fiqi is the sole developer, uses Claude Code for coding
- Product already defined — this is execution phase
- PRD v2 + additions is the source of truth for requirements
