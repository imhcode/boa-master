# Plan: Hanya Tampilkan Message Agent di Chat (Tanpa Reasoning/JSON)

## Goal
Saat debate, response agent/persona di chat **hanya menampilkan `message` field** saja — bukan seluruh raw LLM output (reasoning tokens, JSON wrapper, structured metadata).

## Current Context

### Problem Analysis
Ada **2 masalah berbeda** yang menyebabkan output agent tidak bersih di chat:

#### 1. Reasoning Tokens Tertampilkan
**File:** `server/src/engine/llm-client.ts` line 289
```ts
const chunk = delta?.content || delta?.reasoning_content;
```
GLM models (dan beberapa model lain) mengirim `reasoning_content` (chain-of-thought internal) **sebelum** `content` actual. Kedua field ini di-yield ke stream, sehingga reasoning reasoning ikut tampil di chat.

#### 2. JSON Structure Tertampilkan
**File:** `server/src/engine/debate-engine.ts` lines 432-441
```ts
for await (const chunk of stream) {
  fullMessage += chunk;
  yield { type: 'text', chunk, agentName: nextAgent.name };
}
```
LLM output berupa JSON: `{ "message": "...", "emotion": "frustrated", ... }`. Seluruh token (termasuk `{`, `"message":`, dll.) di-stream mentah ke client. User melihat JSON mentah, bukan hanya isi pesan.

#### 3. `debate:agent:done` Pakai Raw Accumulated Text
**File:** `server/src/websocket/websocket.gateway.ts` line 239
```ts
message: accumulated,  // ← raw LLM output, bukan parsed message
```
Event done mengirim full raw text, bukan parsed `message` field.

### Data Flow Saat Ini
```
LLM API → [reasoning_content + content tokens]
  → llm-client.ts (streamModel) yields ALL tokens
    → debate-engine.ts (processUserMessageStream) yields 'text' chunks raw
      → websocket.gateway.ts emits 'debate:agent:message' per chunk
        → Client sees: reasoning... + { "message": "...", "emotion": ...
```

### Data Flow yang Diinginkan
```
LLM API → [reasoning_content + content tokens]
  → llm-client.ts: SKIP reasoning_content, only yield content
    → debate-engine.ts: Buffer ALL content tokens, parse JSON
      → Extract 'message' field only
      → Yield 'text' chunks from parsed message (simulated stream)
        → Client sees: "pesan bersih dari agent" (streaming)
```

## Proposed Approach

### Strategy: Buffer-then-Stream
1. **LLM level**: Hanya yield `content`, skip `reasoning_content`
2. **Engine level**: Buffer full response → parse JSON → extract `message` → stream `message` sebagai simulated chunks
3. **Gateway level**: `debate:agent:done` kirim `result.message` (parsed), bukan `accumulated` (raw)

**Trade-off:** True LLM streaming hilang (karena perlu buffer dulu untuk parse JSON). Tapi UX tetap smooth karena kita simulate streaming dari parsed message.

**Alternatif yang dipertimbangkan:**
- ❌ Regex-based live extraction — terlalu fragile, JSON bisa multi-line
- ❌ Dua LLM call (1 streaming untuk message, 1 untuk metadata) — 2x biaya & latency
- ❌ Structured output API — tidak semua model support

## Step-by-Step Plan

### Step 1: Filter `reasoning_content` di LLM Client
**File:** `server/src/engine/llm-client.ts`

Di method `streamModel()` (line ~289):
```ts
// BEFORE:
const chunk = delta?.content || delta?.reasoning_content;

// AFTER:
const chunk = delta?.content;
// reasoning_content intentionally skipped — internal thinking, not for user display
```

Juga di `callModel()` (line 205):
```ts
// BEFORE:
const content = message?.content || message?.reasoning_content;

// AFTER:
const content = message?.content;
```

**Catatan:** Ini juga perlu dilakukan di `resilient-llm.ts` jika ada override serupa.

### Step 2: Buffer & Parse di Debate Engine Streaming
**File:** `server/src/engine/debate-engine.ts`

Di method `processUserMessageStream()` (lines 432-441):

**BEFORE:**
```ts
let fullMessage = '';
const stream = this.llm.generateStreamRaw(turnPrompt, systemPrompt);
for await (const chunk of stream) {
  fullMessage += chunk;
  yield { type: 'text', chunk, agentName: nextAgent.name };
}
const parsed = parseLLMResponse(fullMessage);
```

**AFTER:**
```ts
let fullMessage = '';
const stream = this.llm.generateStreamRaw(turnPrompt, systemPrompt);

// Buffer all LLM tokens silently (don't stream raw JSON to client)
for await (const chunk of stream) {
  fullMessage += chunk;
}

// Parse the JSON response to extract clean message
const parsed = parseLLMResponse(fullMessage);

// Stream only the clean message field to client (simulated streaming)
const messageText = parsed.message;
const chunkSize = 4;
for (let i = 0; i < messageText.length; i += chunkSize) {
  yield {
    type: 'text',
    chunk: messageText.slice(i, i + chunkSize),
    agentName: nextAgent.name,
  };
}
```

### Step 3: Fix `debate:agent:done` di WebSocket Gateway
**File:** `server/src/websocket/websocket.gateway.ts`

Di method `streamAgentResponse()` (line ~239):

**BEFORE:**
```ts
this.server.to(debateId).emit('debate:agent:done', {
  debateId,
  agentName,
  message: accumulated,  // raw LLM output
});
```

**AFTER:**
```ts
this.server.to(debateId).emit('debate:agent:done', {
  debateId,
  agentName,
  message: result?.message ?? accumulated,  // prefer parsed message from engine
});
```

### Step 4: (Optional) Tambah Helper `streamText` di Engine
Buat utility function untuk simulated streaming agar konsisten:

**File:** `server/src/engine/debate-engine.ts` (new private method)
```ts
private async *simulateStream(text: string, agentName: string): AsyncGenerator<{type: 'text'; chunk: string; agentName: string}> {
  const chunkSize = 4;
  for (let i = 0; i < text.length; i += chunkSize) {
    yield {
      type: 'text' as const,
      chunk: text.slice(i, i + chunkSize),
      agentName,
    };
    // Small delay for natural typing feel
    await new Promise(resolve => setTimeout(resolve, 15));
  }
}
```

## Files to Change

| File | Change |
|------|--------|
| `server/src/engine/llm-client.ts` | Skip `reasoning_content` in streaming & non-streaming |
| `server/src/engine/resilient-llm.ts` | Skip `reasoning_content` in streaming (if applicable) |
| `server/src/engine/debate-engine.ts` | Buffer LLM response → parse → stream only `message` field |
| `server/src/websocket/websocket.gateway.ts` | Use `result.message` instead of `accumulated` in done event |

## Tests / Validation

1. **Unit test:** `parseLLMResponse()` sudah menangani JSON extraction — verify masih bekerja
2. **Manual test:** Start debate → kirim message → verify chat hanya menampilkan clean message (tanpa JSON, tanpa reasoning)
3. **Edge cases:**
   - LLM response tidak valid JSON → fallback ke `raw.trim().slice(0, 500)` (sudah handled di `parseLLMResponse`)
   - Empty `message` field → tidak crash, yield empty stream
   - Very long message → streaming tetap smooth

## Risks & Tradeoffs

| Risk | Mitigation |
|------|-----------|
| True streaming hilang (latency nambah) | Simulated streaming dengan delay 15ms/chunk tetap memberi feel real-time |
| LLM gagal parse JSON | `parseLLMResponse` sudah punya 3-level fallback: direct parse → regex extract → raw text |
| `reasoning_content` mungkin mengandung info penting | Reasoning hanya untuk internal thinking model, tidak relevan untuk debate message |
| Perubahan breaking untuk client yang parse raw response | Client seharusnya sudah pakai `debate:agent:done` message field, bukan accumulate chunks |

## Open Questions

- Apakah `resilient-llm.ts` juga perlu di-update? Perlu cek apakah ada override `generateStream` yang juga yield `reasoning_content`.
- Apakah client (mobile app) saat ini accumulate `debate:agent:message` chunks atau hanya pakai final `debate:agent:done` message? Ini menentukan apakah fix di Step 3 perlu.
