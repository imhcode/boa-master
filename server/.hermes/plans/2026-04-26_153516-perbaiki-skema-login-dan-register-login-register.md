# Plan: Perbaiki Skema Login & Register

## Goal

Redesign auth system BY ONE AYO untuk mendukung 3 metode autentikasi:
1. **Google OAuth** — auto verified
2. **Email + Password** — verifikasi via 6-digit PIN yang dikirim ke email
3. **Guest** — auto login & verified, tapi saat dihubungkan ke email harus verified dulu

## Current State

### Server (NestJS)
- `User` entity: id, email, display_name, avatar_url, is_guest, is_premium, xp, level, debates_completed
- `AuthService`: hanya `createGuest()` dan `login(userId)` — tidak ada password hashing, tidak ada OAuth, tidak ada verifikasi email
- `AuthController`: `POST /auth/guest`, `POST /auth/login`, `GET /auth/me`, `POST /auth/upgrade`, `GET /auth/check`
- `JwtAuthGuard` — global guard, JWT Bearer token, 30d expiry
- DB: PostgreSQL, `synchronize: true` (dev), tidak ada migration

### Mobile (React Native / Expo)
- `authStore` (Zustand): isAuthenticated, isChecking, logout — sangat minimal
- `apiClient` — centralized fetch wrapper, token dari AsyncStorage `auth_token`
- Tidak ada screen login/register — belum ada UI auth sama sekali

---

## Proposed Approach

### A. Database Schema Changes (User Entity)

Tambahkan kolom baru ke `users`:

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| `password_hash` | varchar(255) | nullable | bcrypt hash, null untuk Google/Guest |
| `google_id` | varchar(255) | nullable, unique | Google OAuth sub/ID |
| `is_verified` | boolean | false | true = email verified (Google auto, email+pin setelah konfirmasi, guest auto) |
| `auth_provider` | enum('guest','email','google') | 'guest' | primary auth method |
| `verification_pin` | varchar(6) | nullable | 6-digit PIN, expired setelah 10 menit |
| `verification_pin_expires_at` | timestamp | nullable | PIN expiry |
| `linked_email` | varchar(255) | nullable | Email yang akan dihubungkan ke guest (belum verified) |

> Catatan: `is_verified` untuk guest = true secara default. Saat guest link ke email, statusnya jadi false sampai email verified.

### B. Server Changes

#### 1. New Dependencies
```
bcrypt (password hashing)
@nestjs/bull / bull (email queue — optional, bisa sync dulu untuk MVP)
nodemailer (send email)
google-auth-library (verify Google ID token)
```

#### 2. New DTOs
- `RegisterDto`: email, password, display_name
- `LoginDto`: email, password
- `GoogleAuthDto`: id_token (Google ID token)
- `VerifyPinDto`: email, pin (6-digit)
- `LinkEmailDto`: email, password (untuk guest yang ingin link ke akun email)
- `ResendPinDto`: email

#### 3. New Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/register` | Public | Register email+password, kirim 6-digit PIN |
| POST | `/auth/login` | Public | Login email+password (hanya jika verified) |
| POST | `/auth/google` | Public | Login/Register via Google ID token |
| POST | `/auth/verify-pin` | Public | Verifikasi 6-digit PIN |
| POST | `/auth/resend-pin` | Public | Kirim ulang PIN ke email |
| POST | `/auth/link-email` | JWT | Guest link ke akun email (kirim PIN) |
| POST | `/auth/link-google` | JWT | Guest link ke akun Google |
| POST | `/auth/guest` | Public | (existing) Auto login guest |
| GET | `/auth/me` | JWT | (existing) Profile |
| POST | `/auth/upgrade` | JWT | (existing) Upgrade premium |

#### 4. AuthService Changes

```
register(email, password, displayName)
  → hash password (bcrypt, saltRounds=12)
  → check email unique
  → generate 6-digit PIN (randomInt(100000, 999999))
  → save PIN + expiry (10 min)
  → kirim PIN via email (nodemailer)
  → return { userId, token (role: 'user', unverified) }

login(email, password)
  → find user by email
  → compare password (bcrypt)
  → check is_verified === true (reject jika belum)
  → return { token, role }

googleAuth(idToken)
  → verify Google ID token (google-auth-library)
  → extract: sub, email, name, picture
  → find user by google_id OR email
  → if exists: update google_id if null, return token
  → if new: create user (is_verified=true, auth_provider='google')
  → return { token, role }

verifyPin(email, pin)
  → find user by email
  → check PIN match + not expired
  → set is_verified = true, clear PIN
  → return { success, token (updated role) }

resendPin(email)
  → find user by email
  → check not already verified
  → generate new PIN, save, kirim email
  → return { success }

linkEmail(userId, email, password)
  → check current user is_guest === true
  → check email not already used
  → hash password, update user
  → set auth_provider = 'email', is_verified = false, is_guest = false
  → generate PIN, kirim email
  → return { success, needsVerification: true }

linkGoogle(userId, idToken)
  → check current user is_guest === true
  → verify Google token
  → update user: google_id, email, display_name, avatar_url
  → set auth_provider = 'google', is_verified = true, is_guest = false
  → return { success }
```

#### 5. Email Service

Buat `EmailService` terpisah:
- Konfigurasi SMTP via env vars: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
- Method: `sendVerificationPin(email, pin, displayName)`
- Template HTML sederhana: "Your BY ONE AYO verification code: {pin}"
- Fallback: jika SMTP belum dikonfigurasi, log PIN ke console (dev mode)

#### 6. Google OAuth Flow

- Client (mobile) menggunakan `@react-native-google-signin/google-signin` untuk mendapatkan ID token
- Kirim ID token ke `POST /auth/google`
- Server verify pakai `google-auth-library` → `OAuth2Client.verifyIdToken()`
- Extract: sub (google_id), email, name, picture
- Client perlu configure `WEB_CLIENT_ID` dari Google Cloud Console

### C. Mobile Changes

#### 1. Auth Store Redesign

```typescript
interface AuthStore {
  // State
  isAuthenticated: boolean;
  isChecking: boolean;
  user: UserProfile | null;
  authProvider: 'guest' | 'email' | 'google' | null;
  isVerified: boolean;

  // Actions
  setAuthenticated: (user, token) => void;
  logout: () => void;
  setVerified: () => void;
  updateUser: (user) => void;
}
```

#### 2. New Screens

| Screen | Path | Description |
|--------|------|-------------|
| LoginScreen | `/login` | Email+password login + Google sign-in button + Guest button |
| RegisterScreen | `/register` | Email, password, confirm password, display name |
| VerifyPinScreen | `/verify-pin` | Input 6-digit PIN (dari register atau link email) |
| LinkAccountScreen | `/link-account` | Guest → link ke email atau Google (dari settings) |

#### 3. App Flow

```
App Start
  → check AsyncStorage for auth_token
  → if token: validate via GET /auth/check
    → if valid: load user profile, go to Home
    → if invalid: clear token, go to Login
  → if no token: go to Login
```

#### 4. Guest Flow
```
Login Screen → "Continue as Guest"
  → POST /auth/guest
  → save token, go to Home (isVerified = true)
  → Settings → "Link Account"
    → choose Email or Google
    → if Email: RegisterScreen → VerifyPinScreen
    → if Google: Google Sign-In → POST /auth/link-google
    → setVerified jika berhasil
```

#### 5. Dependencies Mobile
```
@react-native-google-signin/google-signin
```

### D. Environment Variables (baru)

```env
# SMTP (untuk kirim PIN)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=byoneayo@gmail.com
SMTP_PASS=app-password-here

# Google OAuth
GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com
```

---

## Step-by-Step Implementation

### Phase 1: Server — Entity & Dependencies
1. Install deps: `bcrypt`, `@types/bcrypt`, `nodemailer`, `@types/nodemailer`, `google-auth-library`
2. Update `User` entity — tambah kolom baru (password_hash, google_id, is_verified, auth_provider, verification_pin, verification_pin_expires_at)
3. Tambahkan env vars SMTP dan Google ke `.env`

### Phase 2: Server — Email Service
4. Buat `server/src/email/email.module.ts`
5. Buat `server/src/email/email.service.ts` — sendVerificationPin(), dengan dev fallback (console log)
6. Register EmailModule di AppModule

### Phase 3: Server — Auth Service Redesign
7. Update `auth.service.ts` — tambah register(), login() dengan bcrypt, googleAuth(), verifyPin(), resendPin(), linkEmail(), linkGoogle()
8. Buat DTOs di `server/src/auth/dto/`
9. Update `auth.controller.ts` — tambah endpoints baru, modify existing `/login`

### Phase 4: Server — Google OAuth
10. Buat Google OAuth verification logic di auth.service.ts
11. Test: `POST /auth/google` dengan manual ID token

### Phase 5: Server — Testing & Verification
12. Build & restart server
13. Test setiap endpoint dengan curl:
    - `POST /auth/register` → cek PIN di console log (dev)
    - `POST /auth/verify-pin` → cek is_verified = true
    - `POST /auth/login` → cek reject jika belum verified
    - `POST /auth/google` → (manual token dari Postman)
    - `POST /auth/guest` → lalu `POST /auth/link-email` → `POST /auth/verify-pin`

### Phase 6: Mobile — Auth Store & Screens
14. Redesign `authStore.ts`
15. Buat LoginScreen, RegisterScreen, VerifyPinScreen, LinkAccountScreen
16. Update app navigator — tambah auth flow routing
17. Implement auto-login check di app startup

### Phase 7: Mobile — Google Sign-In
18. Install `@react-native-google-signin/google-signin`
19. Configure Google Sign-In di app
20. Implement Google login di LoginScreen

---

## Files Likely to Change

### Server
| File | Action |
|------|--------|
| `server/src/entities/user.entity.ts` | MODIFY — tambah kolom baru |
| `server/src/auth/auth.service.ts` | MAJOR REWRITE — semua method baru |
| `server/src/auth/auth.controller.ts` | MODIFY — tambah endpoints baru |
| `server/src/auth/auth.module.ts` | MODIFY — import EmailModule |
| `server/src/auth/dto/register.dto.ts` | NEW |
| `server/src/auth/dto/login.dto.ts` | NEW |
| `server/src/auth/dto/google-auth.dto.ts` | NEW |
| `server/src/auth/dto/verify-pin.dto.ts` | NEW |
| `server/src/auth/dto/link-email.dto.ts` | NEW |
| `server/src/auth/dto/resend-pin.dto.ts` | NEW |
| `server/src/email/email.module.ts` | NEW |
| `server/src/email/email.service.ts` | NEW |
| `server/src/app.module.ts` | MODIFY — import EmailModule |
| `server/package.json` | MODIFY — tambah deps |
| `server/.env` | MODIFY — tambah SMTP & Google vars |

### Mobile
| File | Action |
|------|--------|
| `mobile/src/store/authStore.ts` | MAJOR REWRITE |
| `mobile/src/screens/LoginScreen.tsx` | NEW |
| `mobile/src/screens/RegisterScreen.tsx` | NEW |
| `mobile/src/screens/VerifyPinScreen.tsx` | NEW |
| `mobile/src/screens/LinkAccountScreen.tsx` | NEW |
| `mobile/src/navigation/` | MODIFY — auth flow routing |
| `mobile/package.json` | MODIFY — tambah google-signin dep |

---

## Risks & Tradeoffs

1. **Email delivery** — SMTP perlu dikonfigurasi dengan benar. Untuk MVP, gunakan Gmail App Password + dev fallback (console log). Gmail limit 500 email/hari — cukup untuk MVP.

2. **Google OAuth setup** — Perlu Google Cloud Console project + configure OAuth consent screen + WEB_CLIENT_ID. Ini memerlukan setup manual di Google side.

3. **Guest → Email link migration** — Perlu hati-hati dengan data integrity. Saat guest link ke email, semua debate history harus tetap ada (user ID tetap sama, hanya update kolom auth).

4. **PIN brute force** — 6-digit = 1 juta kombinasi. Mitigasi: rate limit (max 5 attempt per 10 menit), auto-expire setelah 10 menit.

5. **synchronize: true di dev** — Perubahan entity otomatis apply ke DB. Aman untuk dev, tapi perlu migration untuk production.

## Open Questions

1. **SMTP provider** — Pakai Gmail App Password untuk MVP, atau setup dedicated transactional email (Resend/SendGrid)? 
2. **Google Client ID** — Apakah sudah punya Google Cloud project? Atau perlu buat baru?
3. **PIN rate limiting** — Implement di level app (simple counter) atau pakai Redis?
4. **Guest data preservation** — Saat guest link ke email dan email sudah ada (registered user lain), merge atau reject?
