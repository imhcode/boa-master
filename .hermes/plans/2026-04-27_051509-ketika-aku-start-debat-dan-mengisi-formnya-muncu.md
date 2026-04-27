# Fix: "You are not part of this debate" Error

## Problem

When user starts a debate and sends their first message/action via WebSocket, the server returns error **"You are not part of this debate"**.

## Root Cause Analysis

### The mismatch flow:

1. **Debate start (REST — works correctly):**
   - Mobile calls `POST /debate/start` with Bearer token
   - Global `JwtAuthGuard` verifies token → `req.user.id` = real UUID (e.g., `550e8400-...`)
   - `DebateService.startDebate(userId, dto)` stores `userId` in `activeDebates` map

2. **User sends message (WebSocket — fails):**
   - Mobile connects: `io(url, { auth: { token: 'eyJ...' } })`
   - Server `getUserId(client)` reads `client.handshake.auth.userId` → **undefined**
   - Falls back to `client.handshake.query.userId` → **undefined**
   - Returns `'anonymous'`
   - `processActionStream()` compares `active.userId !== 'anonymous'` → **MISMATCH**
   - Throws: `"You are not part of this debate"`

### The bug location:

**`server/src/websocket/websocket.gateway.ts` line 360-363:**
```typescript
private getUserId(client: Socket): string {
  const auth = client.handshake.auth as Record<string, unknown> | undefined;
  const query = client.handshake.query;
  return (auth?.userId as string) ?? (query.userId as string) ?? 'anonymous';
}
```

This expects `auth.userId` but mobile sends `auth.token` (JWT string, not a decoded userId).

## Proposed Fix

**Option A (Recommended): Decode JWT on the server side in `getUserId()`**

Modify the gateway to decode the JWT token from `auth.token` and extract the `sub` claim (which is the user UUID). This keeps the mobile client unchanged and is more secure (server validates the token).

Changes:
1. Import `JwtService` from `@nestjs/jwt` into `WebsocketGateway`
2. Inject it via constructor
3. In `getUserId()`, decode `auth.token` using `JwtService.verifyAsync()` to extract `sub`
4. Fallback to `'anonymous'` only if no token or decode fails

**Option B (Quick but less secure): Pass userId from mobile**

Have mobile decode the JWT client-side and send `auth.userId`. This is less secure because the client could spoof the userId.

**Decision: Option A** — server-side JWT decode is the correct approach.

## Step-by-Step Plan

### Step 1: Update `WebsocketGateway` to inject and use `JwtService`

**File:** `server/src/websocket/websocket.gateway.ts`

1. Import `JwtService` from `@nestjs/jwt` and `Inject` from `@nestjs/common`
2. Add `JwtService` to constructor injection
3. Make `getUserId()` async (decode JWT)
4. Update all callers of `getUserId()` to `await` it

### Step 2: Modify `getUserId()` to decode JWT

```typescript
private async getUserId(client: Socket): Promise<string> {
  const auth = client.handshake.auth as Record<string, unknown> | undefined;
  const token = auth?.token as string | undefined;

  if (token) {
    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token);
      return payload.sub;
    } catch {
      this.logger.warn('Invalid JWT token in WebSocket handshake');
    }
  }

  // Fallback: check query param (for testing)
  const query = client.handshake.query;
  return (query.userId as string) ?? 'anonymous';
}
```

### Step 3: Update all callers of `getUserId()`

Three call sites need `await`:
- `handleMessage()` (line 131) — already async
- `handleAction()` (line 166) — already async
- Both already use `try/catch` so no structural change needed

### Step 4: Verify `JwtModule` is globally available

Check if `JwtModule` is registered globally in `AppModule` or `AuthModule`. If not, the gateway module needs to import it.

### Step 5: Build and test

1. `npm run build` in server
2. Restart server
3. Test from mobile: start debate → send message → verify no "not part of this debate" error

## Files to Change

| File | Change |
|------|--------|
| `server/src/websocket/websocket.module.ts` | Import `JwtModule` if not globally available |
| `server/src/websocket/websocket.gateway.ts` | Inject `JwtService`, async `getUserId()`, JWT decode |

## Risks

- **Low risk** — only changes how userId is extracted from WebSocket connections
- If `JwtModule` isn't globally registered, need to ensure it's available in the websocket module
- The `handleConnection()` lifecycle hook doesn't call `getUserId()`, so no impact on connection flow
- JWT decode failure gracefully falls back to `'anonymous'` (same as current behavior)

## Open Questions

None — the fix is straightforward and well-scoped.
