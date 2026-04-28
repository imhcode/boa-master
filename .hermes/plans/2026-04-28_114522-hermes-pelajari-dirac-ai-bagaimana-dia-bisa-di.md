# Plan: Integrasi Dirac AI sebagai AI Orchestrator Layer di BY ONE AYO

## Goal

Menambahkan **Dirac AI** sebagai middleware orchestrator layer antara Backend (NestJS Debate Engine) dan LLM Provider (OpenRouter). Dirac akan mengambil alih tanggung jawab **LLM routing, output validation, context management, dan observability** yang saat ini di-handle secara manual oleh `llm-client.ts`, `resilient-llm.ts`, dan `debate-engine.ts`.

---

## Current Architecture

```
Client (React Native)
    ↕ WebSocket / REST
NestJS Backend
    ↕
DebateEngine (debate-engine.ts)
    ↕
LLMClient (llm-client.ts) → OpenRouter API
    ↕ (fallback)
ResilientLLM (resilient-llm.ts) → 3-layer fallback + circuit breaker
```

**Masalah dengan arsitektur saat ini:**
1. **LLM routing** — hardcoded single model + fallback chain, tidak ada complexity-based routing
2. **Output validation** — parse JSON manual via `parseLLMResponse()`, tidak ada schema validation
3. **Context management** — disimpan di `MessageHistoryItem[]` tanpa smart summarization/compression
4. **Observability** — hanya NestJS logging interceptor, tidak ada dedicated AI tracing
5. **Cost control** — semua request ke model yang sama, tidak ada routing ke model murah untuk task sederhana

---

## Target Architecture

```
Client (React Native)
    ↕ WebSocket / REST
NestJS Backend (DebateEngine)
    ↕
Dirac Layer (Self-Hosted / Cloud)
    ├── Router: ComplexityRouter / CostRouter
    │   └── simple prompt → gpt-4o-mini / claude-haiku
    │   └── complex prompt → gpt-4o / claude-sonnet
    ├── Context Manager: HybridStrategy
    │   └── SummarizationStrategy (model kecil untuk ringkas history lama)
    │   └── SlidingWindowStrategy (fallback)
    ├── Output Validator: ZodValidator
    │   └── Validate LLMResponse schema (message, emotion, targets, argumentStrength)
    │   └── Auto-retry dengan error feedback
    └── Observability: OpenTelemetry / LangFuse
        └── Trace setiap request, token usage, latency, cost
    ↕
OpenRouter API (multi-model)
```

---

## Proposed Approach

### Opsi A: Dirac Self-Hosted (Recommended)

**Deploy Dirac sebagai container terpisah** di samping NestJS server.

```
docker-compose.yml:
  server:     (NestJS)     — port 8082
  dirac:      (Dirac AI)   — port 8000
  postgres:   (database)
```

**Keuntungan:**
- Zero latency overhead untuk cloud round-trip
- Full kontrol konfigurasi
- Flat pricing dari OpenRouter saja, tidak ada biaya Dirac cloud
- Data tidak keluar infra sendiri

### Opsi B: Dirac Cloud (Managed)

Gunakan Dirac cloud API, point `baseURL` ke `https://api.dirac.ai`.

**Keuntungan:**
- Tidak perlu manage container tambahan
- Managed scaling & uptime

**Kekurangan:**
- Extra network hop (latency)
- Biaya $0-$49/bulan
- Data keluar infra

**→ Rekomendasi: Opsi A (Self-Hosted)** karena By One Ayo sudah Dockerized dan latency-sensitive (real-time debate streaming).

---

## Step-by-Step Plan

### Phase 1: Setup Dirac Infrastructure

1. **Tambah Dirac service ke docker-compose.yml**
   - File: `server/docker-compose.yml`
   - Image: `diracai/dirac:latest`
   - Port: 8000 (internal)
   - Volume: `./dirac-config.yaml:/app/config.yaml`

2. **Buat Dirac config YAML**
   - File: `server/dirac-config.yaml`
   - Konfigurasi:
     - Router: `ComplexityRouter` (simple→`openrouter:gpt-4o-mini`, complex→`openrouter:gpt-4o`)
     - Context Manager: `HybridStrategy` (max_tokens: 8000)
     - Validator: `json_schema` (path ke schema)
     - Observability: OpenTelemetry export
   - Environment variables untuk OpenRouter API key

3. **Buat output schema JSON**
   - File: `server/schemas/agent-response.schema.json`
   - Validate: `{ message: string, emotion: string, targets: string[], argumentStrength: enum }`
   - Ini menjamin LLM output selalu sesuai format yang diharapkan

### Phase 2: Buat Dirac Client Adapter di NestJS

4. **Buat `DiracLLMClient` adapter**
   - File: `server/src/engine/dirac-client.ts`
   - Implement `LLMClient` interface yang sudah ada
   - `generate()` → call Dirac REST API `POST /v1/chat/completions`
   - `generateStream()` → call Dirac streaming endpoint
   - Dirac API **OpenAI-compatible**, jadi bisa pakai format request yang sama

5. **Buat `DiracModule` NestJS**
   - File: `server/src/engine/dirac.module.ts`
   - Register `DiracLLMClient` sebagai provider
   - Configuration via `@nestjs/config` (DIRAC_BASE_URL, DIRAC_API_KEY)
   - Conditional: fallback ke original `GLMClient` jika Dirac unavailable

### Phase 3: Integrate ke Debate Engine

6. **Update `debate-engine.ts` constructor**
   - Tambah opsi untuk inject `DiracLLMClient` vs `GLMClient`
   - Config flag: `USE_DIRAC=true` di .env
   - Jika Dirac healthy → gunakan Dirac
   - Jika Dirac down → fallback ke existing ResilientLLM

7. **Update `prompts.ts` — adaptasi untuk Dirac context management**
   - Dirac handle context summarization secara otomatis
   - Tapi kita tetap perlu kirim persona system prompt
   - System prompt tetap dari `buildSystemPrompt()`
   - History messages bisa dikirim lebih banyak karena Dirac akan meng-compress

8. **Remove manual fallback logic (gradual)**
   - `resilient-llm.ts` circuit breaker → diganti Dirac's built-in failover
   - Dirac sudah handle: multi-provider failover, retry, fallback chain
   - Keep `resilient-llm.ts` sebagai ultimate fallback jika Dirac down

### Phase 4: Observability & Monitoring

9. **Setup OpenTelemetry export dari Dirac**
   - Dirac sudah support OTEL export
   - Route ke existing NestJS logging atau external (LangFuse/LangSmith)
   - Trace setiap debate turn: model used, tokens, latency, validation result

10. **Buat dashboard metrics endpoint**
    - File: `server/src/common/health/health.controller.ts` (update)
    - Expose Dirac metrics: `GET /health/dirac`
    - Metrics: request count, avg latency, model distribution, validation pass rate

### Phase 5: Advanced Routing Rules

11. **Persona-based routing**
    - Aggressive persona (CEO, Skeptic) → gunakan model lebih kreatif (claude-sonnet)
    - Analytical persona (Developer, AI Researcher) → gunakan model lebih presisi (gpt-4o)
    - Custom router logic di Dirac config

12. **Debate phase-based routing**
    - Opening/Early turns → model murah (gpt-4o-mini) — introduksi & pertanyaan
    - Mid-game/Clash → model premium (gpt-4o) — argument tajam
    - Last Stand/Coalition → model terbaik (claude-sonnet) — dramatic response

---

## Files Likely to Change

| File | Action | Description |
|------|--------|-------------|
| `server/docker-compose.yml` | Modify | Tambah dirac service |
| `server/dirac-config.yaml` | **Create** | Dirac configuration |
| `server/schemas/agent-response.schema.json` | **Create** | Output validation schema |
| `server/src/engine/dirac-client.ts` | **Create** | Dirac LLM adapter (implements LLMClient) |
| `server/src/engine/dirac.module.ts` | **Create** | NestJS module for Dirac |
| `server/src/engine/debate-engine.ts` | Modify | Support DiracLLMClient injection |
| `server/src/engine/index.ts` | Modify | Export dirac module |
| `server/src/engine/prompts.ts` | Minor | Adapt context handling for Dirac |
| `server/src/common/health/health.controller.ts` | Modify | Add Dirac health check |
| `server/.env` | Modify | Tambah DIRAC_BASE_URL, DIRAC_API_KEY, USE_DIRAC |

---

## Flow Detail: User Message dengan Dirac

```
User: "ini scalable"
    ↓
Backend (DebateEngine.processUserMessage):
    1. Record message
    2. Build action event (message type, strength)
    3. Apply state update (tension, alignment, HR)
    4. Select next agent (turn order)
    ↓
Dirac Layer:
    5. Build context:
       - System prompt (persona + tension state + alignment)
       - Summary of old messages (Dirac's HybridStrategy auto-summarize)
       - Recent messages (sliding window)
       - Current debate state snapshot
    6. Route to model:
       - ComplexityRouter analyzes prompt
       - "ini scalable" → simple/short → route to gpt-4o-mini (cheap)
       - "detailkan market sizing untuk segmen enterprise" → complex → route to gpt-4o
    ↓
LLM (via OpenRouter):
    7. Generate response
    ↓
Dirac Layer (post-process):
    8. Validate output against Zod schema:
       - { message: string, emotion: string, targets: string[], argumentStrength: enum }
       - If invalid → auto-retry with error feedback (max 2 retries)
    9. Log trace (tokens, latency, model used, validation result)
    ↓
Backend:
    10. Parse validated response
    11. Update agent state (tension, alignment based on response)
    12. Check special events (auto-attack, coalition, last stand)
    13. Build TurnResult
    ↓
Client:
    14. Render message + animation (clash if applicable)
```

---

## Cost Impact Analysis

| Scenario | Without Dirac | With Dirac |
|----------|--------------|------------|
| Simple response (opening) | gpt-4o (~$0.01) | gpt-4o-mini (~$0.001) → **90% savings** |
| Complex response (clash) | gpt-4o (~$0.01) | gpt-4o (~$0.01) → same |
| Failed output (retry) | Manual parse fail, crash or fallback | Auto-retry with correction → **higher success rate** |
| Context management | All history sent every time | Compressed/summarized → **30-50% token savings** |

**Estimasi penghematan: 40-60% total LLM cost** untuk debate rata-rata (mix simple + complex turns).

---

## Risks & Mitigations

| Risk | Severity | Mitigation |
|------|----------|------------|
| Dirac container crash | High | Health check + auto-restart, fallback ke existing LLMClient |
| Latency tambahan dari Dirac routing | Medium | Self-hosted (same network), ComplexityRouter classification <100ms |
| Dirac schema validation terlalu ketat → banyak retry | Medium | Tuning threshold, gradual rollout, monitor retry rate |
| Output loss dari context summarization | Medium | HybridStrategy dengan SlidingWindow fallback, keep last 5 turns raw |
| Breaking change di Dirac API | Low | Pin version di Docker image, self-hosted = kita kontrol upgrade |

---

## Open Questions

1. **LangFuse vs OpenTelemetry?** — Apakah sudah ada observability stack yang ingin digunakan? Atau cukup NestJS logging?
2. **Dirac cloud vs self-hosted final decision?** — Self-hosted recommended, tapi perlu konfirmasi infra resources (RAM/CPU untuk container tambahan).
3. **Rollout strategy?** — Apakah langsung semua debate pakai Dirac, atau feature flag per-user (premium only)?
4. **OpenRouter via Dirac** — Dirac support OpenRouter sebagai provider via LiteLLM compatibility. Perlu test apakah streaming dan model fallback bekerja sama baiknya.

---

## Validation & Testing

1. **Unit test**: `dirac-client.ts` — mock Dirac API response, verify LLMClient interface compliance
2. **Integration test**: Deploy Dirac container locally, test full flow dari DebateEngine → Dirac → OpenRouter
3. **Schema validation test**: Kirim intentionally malformed LLM response, verify Dirac auto-retry works
4. **Context management test**: Debate 20+ turns, verify context summarization kicks in and tokens stay within limit
5. **Cost comparison test**: Run 10 identical debates with/without Dirac, compare total token usage
6. **Latency benchmark**: Compare p95 latency DebateEngine→LLM directly vs DebateEngine→Dirac→LLM
7. **Failover test**: Kill Dirac container mid-debate, verify NestJS falls back to existing LLMClient gracefully
