# Control Flow Redesign — Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Consolidate and enforce control flow architecture in BY ONE AYO debate engine. The project already has ~70% of the infrastructure (state machine, circuit breaker, fallback chain) but it's fragmented, duplicated, and not enforced. This plan makes it production-grade.

**Current State:**
- ✅ State machine exists (`state.ts`) — `SessionPhase` enum with 7 phases
- ✅ Circuit breaker exists (`resilient-llm.ts`) — 3-layer fallback + cached responses
- ✅ `LLMError` with `retryable` flag exists (`llm-client.ts`)
- ✅ `parseLLMResponse()` with fallback chain exists (`prompts.ts`)
- ❌ `DebateEngine` does NOT use `resilient-llm.ts` — uses simpler client from `llm-client.ts`
- ❌ No formal state transition enforcement — phases can jump arbitrarily
- ❌ No LLM retry on JSON parse failure — falls through to raw text
- ❌ No schema validation — regex-based JSON extraction only
- ❌ Duplicate `ResilientLLMClient` in 2 files

**Effort estimate:** 2-3 hari, 8 tasks, 4 phases

**Pre-requisite:** Plan 3 Mei (agent-intelligence-upgrade) sebaiknya sudah di-eksekusi terlebih dahulu karena ini memperkuat infrastruktur yang sudah ada.

---

## Phase 1: Merge & Consolidate LLM Resilience (Foundation)

### Task 1: Unify ResilientLLMClient — single source of truth

**Objective:** Eliminate duplicate `ResilientLLMClient` implementations. `DebateEngine` currently uses `createLLMClient()` from `llm-client.ts` (simple model fallback). The advanced 3-layer + circuit breaker client in `resilient-llm.ts` exists but is NOT wired into the engine.

**Files:**
- Modify: `server/src/engine/llm-client.ts` — remove duplicate `ResilientLLMClient` class
- Modify: `server/src/engine/resilient-llm.ts` — become THE single resilient client
- Modify: `server/src/engine/debate-engine.ts` — switch to unified resilient client

**Steps:**

1. Audit `llm-client.ts` — find the duplicate `ResilientLLMClient` class (if any)
2. In `resilient-llm.ts` — add `createResilientClient()` factory function that returns an `LLMClient` interface, so it's a drop-in replacement
3. In `debate-engine.ts` line 96 — change:
   ```typescript
   // BEFORE:
   this.llm = createLLMClient(LLM_CONFIG);
   // AFTER:
   this.llm = createResilientClient(LLM_CONFIG);
   ```
4. Remove any unused `ResilientLLMClient` from `llm-client.ts`
5. Verify `tsc --noEmit` passes

**Verification:** `grep -r "ResilientLLMClient" src/` should only show references to `resilient-llm.ts`

---

### Task 2: Add structured error classification

**Objective:** `LLMError` already has `retryable` boolean. Extend it with error categories so the engine can make code-layer decisions about recovery strategy — matching the Control Flow methodology.

**Files:**
- Modify: `server/src/engine/llm-client.ts` — extend `LLMError`
- Create: `server/src/engine/error-classifier.ts` — standalone error classifier

**Steps:**

1. Add `ErrorCategory` enum to `error-classifier.ts`:
   ```typescript
   export enum ErrorCategory {
     RATE_LIMIT = 'rate_limit',       // 429 — retry with backoff
     TIMEOUT = 'timeout',             // request timeout — retry
     SERVER_ERROR = 'server_error',   // 500/502/503 — retry with fallback
     AUTH_FAILURE = 'auth_failure',   // 401/403 — permanent, don't retry
     INVALID_REQUEST = 'invalid_request', // 400 — permanent
     NETWORK_ERROR = 'network_error', // connection refused/DNS — retry
     PARSE_ERROR = 'parse_error',     // LLM returned garbage — retry LLM call
     UNKNOWN = 'unknown',             // conservative: treat as retryable
   }
   ```

2. Add `classifyError(status: number, message: string): ErrorCategory` function:
   - 429 → RATE_LIMIT
   - 408/ETIMEDOUT → TIMEOUT
   - 500/502/503 → SERVER_ERROR
   - 401/403 → AUTH_FAILURE
   - 400 → INVALID_REQUEST
   - Network errors → NETWORK_ERROR
   - JSON parse failures → PARSE_ERROR

3. Extend `LLMError` with optional `category: ErrorCategory` field

4. Wire classifier into `OpenAICompatClient.generate()` — auto-classify on error

**Verification:** Unit test `error-classifier.test.ts` covering all HTTP status codes + network errors

---

## Phase 2: Formalize State Machine (Enforcement)

### Task 3: Add state transition enforcement

**Objective:** `SessionPhase` exists but transitions are manual — the engine can jump from any phase to any phase. Add explicit transition rules with validation.

**Files:**
- Modify: `server/src/engine/state.ts` — add transition table
- Modify: `server/src/engine/debate-engine.ts` — enforce transitions

**Steps:**

1. Define allowed transitions in `state.ts`:
   ```typescript
   const ALLOWED_TRANSITIONS: Record<SessionPhase, SessionPhase[]> = {
     idle:         ['agent_turn', 'end'],
     user_turn:    ['agent_turn', 'clash', 'auto_attack', 'last_stand', 'end'],
     agent_turn:   ['user_turn', 'clash', 'auto_attack', 'last_stand', 'end'],
     clash:        ['agent_turn', 'user_turn', 'auto_attack', 'last_stand', 'end'],
     auto_attack:  ['user_turn', 'agent_turn', 'last_stand', 'end'],
     last_stand:   ['user_turn', 'end'],
     end:          [],  // terminal state
   };
   ```

2. Add `transitionTo(from: SessionPhase, to: SessionPhase): boolean` pure function:
   ```typescript
   export function canTransition(from: SessionPhase, to: SessionPhase): boolean {
     return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
   }
   ```

3. In `DebateEngine`, wrap every `this.state.session.phase = ...` assignment:
   ```typescript
   private setPhase(newPhase: SessionPhase) {
     if (!canTransition(this.state.session.phase, newPhase)) {
       this.logger.warn(`Invalid transition: ${this.state.session.phase} → ${newPhase}`);
       // Decide: throw or ignore? Log + keep current phase.
       return;
     }
     const oldPhase = this.state.session.phase;
     this.state.session.phase = newPhase;
     this.logger.debug(`Phase: ${oldPhase} → ${newPhase}`);
   }
   ```

4. Find ALL places in `debate-engine.ts` that set `phase` directly and replace with `setPhase()`

**Verification:** Unit test covering all valid + invalid transitions. Grep for direct `phase =` assignments — should be zero after refactor.

---

### Task 4: Add state audit trail

**Objective:** Every state transition gets logged with timestamp, reason, and context. This makes debugging "why did the agent go to clash state?" answerable in seconds instead of hours.

**Files:**
- Create: `server/src/engine/state-audit.ts`
- Modify: `server/src/engine/debate-engine.ts` — wire audit logging

**Steps:**

1. Create `state-audit.ts`:
   ```typescript
   export interface StateAuditEntry {
     timestamp: string;
     from: SessionPhase;
     to: SessionPhase;
     reason: string;
     agentId?: string;      // which agent triggered
     metadata?: Record<string, unknown>; // tension, alignment at time of transition
   }

   export class StateAuditTrail {
     private entries: StateAuditEntry[] = [];
     private maxLength: number = 200;

     record(from: SessionPhase, to: SessionPhase, reason: string, meta?: Record<string, unknown>) { ... }
     getRecent(n: number): StateAuditEntry[] { ... }
     getForPhase(phase: SessionPhase): StateAuditEntry[] { ... }
     toFixedArray(): StateAuditEntry[] { ... }
   }
   ```

2. Add `audit: StateAuditTrail` property to `DebateEngine`

3. In `setPhase()` from Task 3 — add `this.audit.record(oldPhase, newPhase, reason)` with relevant metadata (tension level, alignment, agent name)

4. Include audit trail in debate end summary (for admin/debug)

**Verification:** After a full debate, `audit.getRecent(20)` shows complete phase history with reasons

---

## Phase 3: LLM Output Reliability (Retry + Validation)

### Task 5: Add LLM retry on JSON parse failure

**Objective:** Currently when `parseLLMResponse()` gets garbage JSON, it falls through to raw text extraction — the LLM is never retried. This means the agent sends a degraded response to the user. Fix: retry the LLM call up to 2x with a stricter "you MUST return valid JSON" nudge.

**Files:**
- Modify: `server/src/engine/debate-engine.ts` — add retry wrapper around `parseLLMResponse`
- Modify: `server/src/engine/prompts.ts` — add retry hint parameter

**Steps:**

1. Add a retry wrapper in `debate-engine.ts`:
   ```typescript
   private async generateWithRetry(
     turnPrompt: string,
     systemPrompt: string,
     conversationMessages?: MessageHistoryItem[],
     maxAttempts: number = 3,
   ): Promise<LLMResponse> {
     for (let attempt = 0; attempt < maxAttempts; attempt++) {
       const raw = await this.llm.generate(turnPrompt, systemPrompt, conversationMessages);
       const parsed = parseLLMResponse(raw);

       // Check if response is usable (not empty message fallback)
       if (parsed.message && parsed.message.length > 5 && !parsed.intent) {
         return parsed;  // Valid response
       }

       // On retry, add stricter hint
       if (attempt < maxAttempts - 1) {
         turnPrompt += '\n\n[IMPORTANT: You MUST respond with valid JSON matching the required format. Do NOT include any text outside the JSON.]';
         this.logger.warn(`LLM response invalid (attempt ${attempt + 1}/${maxAttempts}), retrying...`);
       }
     }
     // All retries failed — return last attempt's result (degraded)
     return parsed;
   }
   ```

2. Replace direct `this.llm.generate()` + `parseLLMResponse()` calls in:
   - `generateAgentResponse()` (~line 1091)
   - `generateAutoAttackResponse()` (~line 1195)
   - `generateLastStandResponse()` (~line 1224)
   - Concurrent agent calls (~line 1134)

3. Keep the streaming path (`generateStreamRaw`) separate — no retry on stream (latency-sensitive, user is watching). Only retry non-streaming calls.

**Verification:** Log shows retry attempts. Degraded responses should drop significantly.

---

### Task 6: Add output schema validation

**Objective:** Replace regex-based JSON extraction with proper schema validation. Currently `parseLLMResponse` does `JSON.parse` with try/catch + regex fallback. Add optional runtime type checking to catch structurally invalid responses (e.g. `message` is a number, `targets` is a string).

**Files:**
- Modify: `server/src/engine/prompts.ts` — add validation to `parseLLMResponse`
- Create: `server/src/engine/response-validator.ts` — standalone validator

**Steps:**

1. Create `response-validator.ts`:
   ```typescript
   export interface ValidatedLLMResponse {
     valid: boolean;
     response: LLMResponse;
     errors: string[];  // list of validation issues found
   }

   export function validateLLMResponse(data: unknown): ValidatedLLMResponse {
     const errors: string[] = [];
     if (typeof data !== 'object' || data === null) {
       return { valid: false, response: defaultResponse(), errors: ['not an object'] };
     }
     const obj = data as Record<string, unknown>;

     // message: required, string, non-empty
     if (typeof obj.message !== 'string' || obj.message.trim().length === 0) {
       errors.push('message: must be non-empty string');
     }
     // emotion: if present, must be string
     if (obj.emotion !== undefined && typeof obj.emotion !== 'string') {
       errors.push('emotion: must be string');
     }
     // targets: if present, must be string[]
     if (obj.targets !== undefined && !Array.isArray(obj.targets)) {
       errors.push('targets: must be array');
     }
     // mentions: if present, must be string[]
     if (obj.mentions !== undefined && !Array.isArray(obj.mentions)) {
       errors.push('mentions: must be array');
     }
     // argumentStrength: if present, must be 'low'|'medium'|'high'
     const validStrengths = ['low', 'medium', 'high'];
     if (obj.argumentStrength !== undefined && !validStrengths.includes(obj.argumentStrength as string)) {
       errors.push('argumentStrength: must be low/medium/high');
     }

     return {
       valid: errors.length === 0,
       response: buildResponse(obj),  // sanitize & cast
       errors,
     };
   }
   ```

2. Wire into `parseLLMResponse` — after successful `JSON.parse`, run `validateLLMResponse`. If invalid, log warnings and proceed with sanitized defaults instead of silent failures.

3. **Do NOT reject** invalid responses (that would be too aggressive for UX) — instead, sanitize to defaults and log. This gives observability without breaking the debate flow.

**Verification:** Unit tests for valid/invalid responses. Check logs for validation warnings.

---

## Phase 4: Integration & Observability

### Task 7: Add engine health metrics

**Objective:** Expose control flow metrics so you can see: how often does LLM retry? How often does circuit breaker trip? What's the average response latency per layer? This turns the "does it work?" question into "here's the data."

**Files:**
- Create: `server/src/engine/engine-metrics.ts`
- Modify: `server/src/engine/debate-engine.ts` — wire metrics collection
- Modify: `server/src/debate/debate.service.ts` — expose metrics endpoint

**Steps:**

1. Create `engine-metrics.ts`:
   ```typescript
   export interface EngineMetrics {
     llmCalls: {
       total: number;
       successful: number;
       retried: number;
       circuitBreakerTrips: number;
       avgLatencyMs: number;
       byLayer: { layer1: number; layer2: number; layer3: number; cached: number };
     };
     stateTransitions: {
       total: number;
       invalidAttempts: number;  // blocked by Task 3 enforcement
     };
     responseValidation: {
       total: number;
       validFirstAttempt: number;
       validAfterRetry: number;
       degradedFallback: number;
     };
   }
   ```

2. Collect metrics in `DebateEngine`:
   - LLM call latency → before/after each `this.llm.generate()`
   - Retry count → in `generateWithRetry()`
   - Transition enforcement → in `setPhase()`
   - Validation results → in `parseLLMResponse()`

3. Expose via existing REST endpoint or WebSocket event:
   ```
   GET /debate/metrics?debateId=xxx
   ```

**Verification:** After 2-3 debates, metrics show realistic data (retries > 0, latencies in seconds, etc.)

---

### Task 8: Build, deploy, and integration test

**Objective:** Compile, deploy to Docker, run a full debate, verify all control flow mechanisms work end-to-end.

**Files:**
- All modified files from Tasks 1-7

**Steps:**

1. Run `tsc --noEmit` — fix any type errors
2. Run existing tests: `npm test` in server/
3. Build Docker: `docker compose build` at `/media/fiqi/WORK/projectsm/by-one-ayo/server/`
4. Deploy: `docker compose up -d`
5. Run a test debate via WebSocket:
   - Start debate with 2 agents
   - Send 5+ messages
   - Trigger tension spike (get agents heated)
   - Verify auto-attack fires correctly
   - End debate
6. Check logs for:
   - `[StateAudit]` transitions with reasons
   - `[LLM Retry]` retry attempts (if any)
   - `[Validation]` warnings (if any)
   - `[Metrics]` final metrics output
7. Check `/debate/metrics` endpoint returns data

**Verification:** Full debate completes successfully. Logs show audit trail. Metrics endpoint returns data. No unhandled exceptions.

---

## Summary of ALL Changes

### New Files (4)
| File | Purpose |
|---|---|
| `src/engine/error-classifier.ts` | Structured error classification (Rate Limit, Timeout, etc.) |
| `src/engine/state-audit.ts` | State transition audit trail |
| `src/engine/response-validator.ts` | LLM response schema validation |
| `src/engine/engine-metrics.ts` | Engine health metrics collector |

### Modified Files (5)
| File | Changes |
|---|---|
| `src/engine/llm-client.ts` | Remove duplicate ResilientLLMClient, extend LLMError with category |
| `src/engine/resilient-llm.ts` | Add `createResilientClient()` factory for drop-in replacement |
| `src/engine/debate-engine.ts` | Switch to resilient client, add `setPhase()`, wire retry + audit + metrics |
| `src/engine/prompts.ts` | Wire response validator into `parseLLMResponse()` |
| `src/engine/state.ts` | Add `canTransition()` function + transition table |

### What stays the same:
- `SessionPhase` enum — already good, 7 phases
- `EngineState` structure — immutable snapshots, no changes
- `applyEvent()` pure function — no changes
- `resilient-llm.ts` circuit breaker logic — already solid, just needs factory function
- All domain logic (tension, alignment, influence, scoring) — untouched

### No overlap with Plan 3 Mei:
- Plan 3 Mei = Intelligence upgrade (token limit, multi-turn, CoT, prompt quality, security)
- Plan ini = Reliability upgrade (state enforcement, retry, validation, metrics)
- Both can be executed independently but plan 3 Mei should ideally go first

### Dependency graph:
```
Task 1 (unify client) ──┐
                        ├──→ Task 5 (retry on parse) ──→ Task 7 (metrics) ──→ Task 8 (deploy)
Task 2 (error classify) ┘           │
                                     ▼
                              Task 6 (schema validation)

Task 3 (state transitions) ──→ Task 4 (audit trail) ──→ Task 7 (metrics) ──→ Task 8 (deploy)
```

### Risk mitigation:
- **Low risk:** All changes are additive. No existing behavior is removed — only strengthened.
- **Rollback:** Each task is independently revertable via git.
- **Testing:** Existing test suite passes before and after. New tests for each task.
