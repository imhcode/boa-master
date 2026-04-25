# BY ONE AYO — AI Social-Emotional Debate Engine

> Train your thinking through AI debate

## 📱 Overview

BY ONE AYO adalah mobile app untuk simulasi debat AI multi-agent dengan:
- Dinamika sosial (ally vs opponent)
- Tekanan emosional (HR + tension)
- Interaksi cinematic (blur/clash)
- AI yang bisa menyerang, membela, dan berkoalisi

## 🛠 Tech Stack

| Layer | Tech |
|-------|------|
| **Mobile** | React Native / Expo (expo-router) |
| **Backend** | NestJS (TypeScript) |
| **Database** | PostgreSQL + TypeORM |
| **Real-time** | Socket.IO (WebSocket) |
| **LLM** | OpenRouter API |
| **Auth** | JWT (Guest + Login) |

## 📁 Project Structure

```
by-one-ayo/
├── mobile/                 # React Native / Expo app
│   ├── app/               # expo-router screens
│   │   ├── (auth)/        # Splash
│   │   ├── (onboarding)/  # Onboarding flow
│   │   ├── (main)/        # Tab screens (home, persona, history, replay, result)
│   │   └── debate/        # Debate screen
│   └── src/
│       ├── animations/    # Reanimated hooks + cinematic components
│       ├── components/    # Reusable UI components
│       ├── contexts/      # React contexts (Tutorial)
│       ├── store/         # Zustand stores
│       ├── theme/         # Colors, spacing, typography, ThemeProvider
│       ├── types/         # TypeScript types
│       └── utils/         # API client, socket, helpers
├── server/                # NestJS backend
│   └── src/
│       ├── auth/          # JWT auth (guest + login)
│       ├── common/        # Filters, interceptors, health
│       ├── config/        # Database config
│       ├── data/          # Persona library (20 personas)
│       ├── debate/        # Debate controller + service
│       ├── engine/        # Core debate engine
│       │   ├── types.ts          # Engine types & config
│       │   ├── tension.ts        # Tension system
│       │   ├── alignment.ts      # Alignment system
│       │   ├── hrSystem.ts       # Heart rate simulation
│       │   ├── turnOrder.ts      # Turn order manager
│       │   ├── userActions.ts    # User action processor
│       │   ├── special-attacks.ts # Boss Moment + Last Stand
│       │   ├── influence.ts      # Influence, Alliance, Coalition
│       │   ├── prompts.ts        # LLM prompt architecture
│       │   ├── llm-client.ts     # OpenRouter integration
│       │   ├── engine.ts         # Core debate loop (processTurn)
│       │   ├── scoring.ts        # Logic/Defense/Consistency + XP
│       │   └── index.ts          # Barrel exports
│       ├── history/       # Debate history
│       ├── leaderboard/   # Global leaderboard
│       ├── persona/       # Persona controller + service
│       ├── rate-limit/    # Rate limiting (Free 5/day, Premium unlimited)
│       ├── types/         # Shared TypeScript types
│       └── websocket/     # Socket.IO gateway
└── CLAUDE.md              # Full PRD (source of truth)
```

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- Expo CLI (`npx expo`)
- OpenRouter API key

### Server Setup

```bash
cd server

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your database URL and OpenRouter key

# Run migrations
npx typeorm migration:run -d src/config/data-source.ts

# Start development server
npm run start:dev
```

### Mobile Setup

```bash
cd mobile

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your API URL

# Start Expo
npx expo start
```

### Environment Variables

**Server (.env):**
```
PORT=3000
DATABASE_URL=postgresql://user:pass@localhost:5432/by_one_ayo
JWT_SECRET=your-secret-key
OPENROUTER_API_KEY=sk-or-...
CORS_ORIGIN=exp://localhost:8081
```

**Mobile (.env):**
```
EXPO_PUBLIC_API_URL=http://localhost:3000
EXPO_PUBLIC_SOCKET_URL=http://localhost:3000
```

## 🎮 Core Features

### Debate Engine
- **State Machine**: Tension (0-100), Alignment (-100 to +100), Heart Rate
- **Turn Order**: Weighted random with mention priority
- **Auto Attack (Boss Moment)**: tension ≥ 85, cinematic overlay
- **Last Stand (Premium)**: 1v2 mode when opponents overwhelm
- **Coalition**: 2+ agents ally < -50 → coordinated attack

### Scoring
- **Logic** (40%): Argument strength & validity
- **Defense** (30%): Counter-argument quality
- **Consistency** (30%): Position coherence
- **XP & Levels**: Progression system

### Freemium Model
- **Free**: 5 debates/day, basic personas
- **Premium**: Unlimited debates, premium personas, Last Stand, video export

## 🧪 Development

```bash
# Type check server
cd server && npx tsc --noEmit

# Type check mobile
cd mobile && npx tsc --noEmit

# Run server tests
cd server && npx jest

# Start server in dev mode
cd server && npm run start:dev
```

## 📋 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/guest` | Create guest account |
| POST | `/auth/login` | Login with credentials |
| GET | `/personas` | List all personas |
| GET | `/personas/:name` | Get persona detail |
| POST | `/debate/start` | Start new debate |
| GET | `/debate/:id` | Get debate state |
| GET | `/debate/history` | Get user history |
| GET | `/debate/leaderboard` | Global leaderboard |
| GET | `/health` | Health check |

### WebSocket Events

| Event | Direction | Description |
|-------|-----------|-------------|
| `debate:join` | Client → Server | Join debate room |
| `debate:message` | Client → Server | Send user message |
| `debate:turn` | Server → Client | Agent response |
| `debate:tension` | Server → Client | Tension update |
| `debate:alignment` | Server → Client | Alignment update |
| `debate:clash` | Server → Client | Clash between agents |
| `debate:auto-attack` | Server → Client | Boss Moment trigger |
| `debate:last-stand` | Server → Client | Last Stand mode |
| `debate:coalition` | Server → Client | Coalition formed |
| `debate:end` | Server → Client | Debate ended |

## 📄 License

Private — All rights reserved.
