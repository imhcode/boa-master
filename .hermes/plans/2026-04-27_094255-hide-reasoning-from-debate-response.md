# Plan: Hanya Tampilkan Message (Bukan Reasoning) di Agent Debate Response

## Goal

Agent response saat debate hanya menampilkan **message/final content** saja di chat, tanpa menampilkan reasoning/internal thinking dari model LLM.

## Current Context

Model GLM yang digunakan memiliki mode **reasoning** yang menghasilkan dua field dalam response:
- `content` → pesan final yang seharusnya ditampilkan ke user
- `reasoning_content` → proses berpikir internal model (TIDAK boleh tampil di chat)

### Masalah

Di `server/src/engine/llm-client.ts` ada 2 lokasi yang salah:

**1. Non-streaming (line 205):**
```ts
const content = message?.content || message?.reasoning_content;
```
Fallback ke `reasoning_content` menyebabkan reasoning ikut terkirim jika `content` kosong.

**2. Streaming (line 289):**
```ts
const chunk = delta?.content || delta?.reasoning_content;
```
Saat streaming, model GLM reasoning mengirim `reasoning_content` chunks dulu (fase thinking), baru kemudian `content` chunks (fase jawaban). Karena `content` null selama fase reasoning, `||` fallback ke `reasoning_content` — **seluruh proses berpikir ikut di-stream ke user**.

### Flow Saat Ini (Broken)
```
Model streaming → reasoning_content chunks → || fallback → dikirim ke user ❌
                → content chunks          → langsung dipakai    ✅
```

## Proposed Approach

Hapus fallback ke `reasoning_content` di kedua lokasi. Hanya gunakan `content` field.

### Tradeoff
- **Pro**: User hanya melihat pesan final, sesuai CLAUDE.md spec ("Max: 2–4 kalimat, short, punchy")
- **Con**: Jika model hanya mengembalikan `reasoning_content` tanpa `content`, response akan kosong (EMPTY_RESPONSE error → fallback model akan mencoba)
- **Mitigasi**: Model debate seharusnya TIDAK menggunakan reasoning mode. Jika perlu, configure model via env untuk non-reasoning variant, atau pastikan `content` selalu diisi.

## Step-by-Step Plan

### Step 1: Edit `server/src/engine/llm-client.ts` — Non-streaming
**Line 203-208**, ubah:
```ts
// BEFORE
// GLM models return content in reasoning_content when using reasoning mode
const message = data?.choices?.[0]?.message;
const content = message?.content || message?.reasoning_content;
if (typeof content !== 'string' || content.trim().length === 0) {
  throw new LLMError('No content in response', 'EMPTY_RESPONSE', true, model);
}
return content;
```
```ts
// AFTER
// Only use content field — ignore reasoning_content to prevent internal thinking from leaking to users
const message = data?.choices?.[0]?.message;
const content = message?.content;
if (typeof content !== 'string' || content.trim().length === 0) {
  throw new LLMError('No content in response', 'EMPTY_RESPONSE', true, model);
}
return content;
```

### Step 2: Edit `server/src/engine/llm-client.ts` — Streaming
**Line 289**, ubah:
```ts
// BEFORE
const chunk = delta?.content || delta?.reasoning_content;
```
```ts
// AFTER
// Only stream content — skip reasoning_content chunks silently
const chunk = delta?.content;
```

### Step 3: Rebuild & Deploy Docker Container
```bash
docker compose -f "/home/fiqi/PROJECTS SM/by-one-ayo/server/docker-compose.yml" up -d --build
```

### Step 4: Verify
- Start debate di mobile app
- Pastikan agent response hanya berisi pesan singkat (2-4 kalimat)
- Tidak ada reasoning/internal thinking yang muncul di chat
- Streaming tetap berjalan smooth (hanya content chunks yang di-stream)

## Files to Change

| File | Change |
|------|--------|
| `server/src/engine/llm-client.ts` | Line 203-208: remove `reasoning_content` fallback |
| `server/src/engine/llm-client.ts` | Line 289: remove `reasoning_content` from streaming |

Total: **1 file, 2 edit kecil**

## Risks

1. **Model tanpa `content`** → Jika model GLM reasoning mode tidak mengisi `content` sama sekali, akan trigger EMPTY_RESPONSE error. Fallback model akan mencoba. Jika semua model gagal, user mendapat error.
   - *Mitigasi*: Pastikan model yang dikonfigurasi mengisi `content`. Jika menggunakan reasoning model, pertimbangkan switch ke non-reasoning variant untuk use case debate.

2. **Streaming terasa lambat di awal** → Karena reasoning chunks sekarang di-skip, user tidak melihat apa-apa selama fase thinking model. Bisa terasa "lag" sebelum pesan muncul.
   - *Mitigasi*: Ini adalah behavior yang benar. Typing indicator ("Skeptic is thinking…") sudah menangani expectation user.

## Open Questions

- Apakah perlu menambahkan flag/option di LLMConfig untuk enable/disable reasoning content fallback? (Saat ini: tidak perlu, langsung hapus saja)
- Apakah model yang dipakai saat ini memang reasoning model? Jika ya, mungkin perlu diganti ke non-reasoning variant untuk performa debate yang lebih baik.
