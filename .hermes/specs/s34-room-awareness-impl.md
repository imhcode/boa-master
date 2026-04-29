# §34 Room Awareness & Social Interaction — Implementation Spec

## Project Context
- **Server**: NestJS + TypeORM, path: `/media/fiqi/WORK/projectsm/by-one-ayo/server/src/`
- **Mobile**: React Native + Expo + Zustand, path: `/media/fiqi/WORK/projectsm/by-one-ayo/mobile/src/`
- **Existing entities**: `agent.entity.ts`, `debate.entity.ts`, `turn.entity.ts`, `score.entity.ts`, `persona.entity.ts`, `user.entity.ts`
- **Existing engine modules**: `debate-engine.ts`, `types.ts`, `prompts.ts`, `tension.ts`, `alignment.ts`, `influence.ts`, `turn-order.ts`, `state.ts`, `actions.ts`, `scoring.ts`, `special-attacks.ts`, `heart-rate.ts`, `llm-client.ts`, `resilient-llm.ts`
- **Existing WS gateway**: `websocket/websocket.gateway.ts` using Socket.IO namespace `/ws`
- **Existing mobile store**: `store/debateStore.ts` (Zustand)
- **Existing mobile hook**: `hooks/useDebateSocket.ts` (socket.io-client)

---

## PHASE 1: Database Entities

### 1a. Create `server/src/entities/room-relation.entity.ts`

```typescript
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Debate } from './debate.entity';
import { Agent } from './agent.entity';

export type RelationType = 'ally' | 'neutral' | 'opponent';

@Entity('room_relations')
@Index(['debate_id', 'source_agent_id', 'target_agent_id'], { unique: true })
export class RoomRelation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debate_id: string;

  @Column({ type: 'uuid' })
  source_agent_id: string;

  @Column({ type: 'uuid', nullable: true })
  target_agent_id: string;  // NULL = relation to user

  @Column({ type: 'enum', enum: ['ally', 'neutral', 'opponent'], default: 'neutral' })
  relation_type: RelationType;

  @Column({ type: 'int', default: 0 })
  strength: number;  // -100 to +100

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @ManyToOne(() => Debate)
  debate: Debate;

  @ManyToOne(() => Agent)
  source_agent: Agent;

  @ManyToOne(() => Agent, { nullable: true })
  target_agent: Agent;
}
```

### 1b. Create `server/src/entities/room-event.entity.ts`

```typescript
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { Debate } from './debate.entity';
import { Agent } from './agent.entity';

export type RoomEventType =
  | 'agent_mention'
  | 'agent_reply'
  | 'ally_forming'
  | 'clash_between_agents'
  | 'coalition_signal'
  | 'silent_agreement'
  | 'intervention';

@Entity('room_events')
@Index(['debate_id', 'turn'])
export class RoomEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debate_id: string;

  @Column({ type: 'int' })
  turn: number;

  @Column({ type: 'enum', enum: [
    'agent_mention', 'agent_reply', 'ally_forming',
    'clash_between_agents', 'coalition_signal',
    'silent_agreement', 'intervention',
  ] })
  event_type: RoomEventType;

  @Column({ type: 'uuid', nullable: true })
  source_agent_id: string;

  @Column({ type: 'uuid', nullable: true })
  target_agent_id: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @ManyToOne(() => Debate)
  debate: Debate;

  @ManyToOne(() => Agent, { nullable: true })
  source_agent: Agent;

  @ManyToOne(() => Agent, { nullable: true })
  target_agent: Agent;
}
```

### 1c. Update `server/src/entities/index.ts`
Add exports for `RoomRelation` and `RoomEvent`.

---

## PHASE 2A: Engine — Room Awareness Types & Core Logic

### 2a.1 Create `server/src/engine/room-awareness.types.ts`

```typescript
// Room context injected into agent prompts
export interface RoomContext {
  participants: Participant[];
  socialGraph: SocialRelation[];
  activeTopic: string;
  recentEvents: RoomEventSnapshot[];
}

export interface Participant {
  id: string;
  name: string;
  role: 'user' | 'agent';
  mode: 'ally' | 'neutral' | 'opponent';
  tension: number;
  isThinking: boolean;
}

export interface SocialRelation {
  source: string;
  target: string;
  type: 'ally' | 'neutral' | 'opponent';
  strength: number;  // -100 to +100
}

export interface RoomEventSnapshot {
  type: RoomEventType;
  agents: string[];
  turn: number;
  description?: string;
}

export type RoomEventType =
  | 'agent_mention'
  | 'agent_reply'
  | 'ally_forming'
  | 'clash_between_agents'
  | 'coalition_signal'
  | 'silent_agreement'
  | 'intervention';

// Agent response with room awareness fields
export interface AgentMessageWithAwareness {
  message: string;
  emotion: string;
  targets: string[];
  argumentStrength: 'strong' | 'medium' | 'weak';
  raw: string;
  // Room awareness fields
  mentions?: string[];
  replyTo?: string;
  intent: 'support' | 'attack' | 'question' | 'neutral' | 'pivot';
}

// Config for concurrent agent resolution
export interface ConcurrentConfig {
  maxSimultaneous: number;        // default: 2
  staggerDelay: [number, number]; // [min, max] ms — default: [300, 1500]
  collisionResolution: boolean;   // default: true
  mentionThreshold: number;       // probability 0-1 — default: 0.6
  replyProbability: number;       // probability 0-1 — default: 0.4
  maxSelfDiscussionTurns: number; // default: 2
  mentionCooldown: number;        // ms — default: 5000
}

export const DEFAULT_CONCURRENT_CONFIG: ConcurrentConfig = {
  maxSimultaneous: 2,
  staggerDelay: [300, 1500],
  collisionResolution: true,
  mentionThreshold: 0.6,
  replyProbability: 0.4,
  maxSelfDiscussionTurns: 2,
  mentionCooldown: 5000,
};

// Events emitted during room-aware processing
export interface RoomAwarenessEvent {
  type: 'agent_thinking' | 'agent_mention' | 'clash_agents' | 'room_update' | 'coalition_signal' | 'ally_forming';
  data: Record<string, unknown>;
}
```

### 2a.2 Create `server/src/engine/social-graph.ts`

Social graph manager — pure functions for managing agent-to-agent relations.

Key functions:
- `createInitialRelations(agents: AgentState[]): SocialRelation[]` — create neutral relations for all pairs
- `boostRelation(graph: SocialRelation[], source: string, target: string, amount: number): SocialRelation[]`
- `damageRelation(graph: SocialRelation[], source: string, target: string, amount: number): SocialRelation[]`
- `updateSocialGraph(graph: SocialRelation[], event: RoomEventSnapshot): SocialRelation[]` — applies event effects:
  - `agent_mention` with support intent → boost +5
  - `agent_mention` with attack intent → damage -8
  - `ally_forming` → mutual boost +10
  - `coalition_signal` → damage to user -5 per agent
- `getRelation(graph: SocialRelation[], source: string, target: string): SocialRelation | undefined`
- `classifyRelation(strength: number): 'ally' | 'neutral' | 'opponent'`

### 2a.3 Create `server/src/engine/room-context.ts`

Builds the RoomContext snapshot from current engine state.

Key function:
- `buildRoomContext(agents: AgentState[], user: UserState, session: SessionState, topic: string, messages: MessageHistoryItem[], socialGraph: SocialRelation[], recentEvents: RoomEventSnapshot[]): RoomContext`
- `formatRoomContextForPrompt(ctx: RoomContext): string` — formats the room context as a text block to inject into system prompt:
```
ROOM CONTEXT:
- Participants: User (neutral), Skeptic (opponent, ⚔️🔥72), CEO (opponent, ⚔️🔥65), Supportive Friend (ally, 🤝🔥45)
- Last event: Skeptic attacked User's market sizing argument
- Social: Skeptic↔CEO share opponent alignment, Supportive Friend supports User

You MAY mention other participants by name using @name.
You MAY reply to specific arguments using [reply_to: agent_name].
```

---

## PHASE 2B: Engine — Concurrent Resolver & Integration

### 2b.1 Create `server/src/engine/concurrent-resolver.ts`

Handles parallel agent response generation and collision resolution.

Key functions:
- `selectConcurrentAgents(primaryAgent: AgentState, allAgents: AgentState[], context: RoomContext, config: ConcurrentConfig): AgentState[]`
  - Rules: mentioned agents get priority, high tension agents likely to react, low tension allies may stay silent
  - Returns up to `maxSimultaneous` agents (including primary)
  - Self-discussion counter: if `selfDiscussionTurns >= maxSelfDiscussionTurns`, force only primary
- `resolveCollisions(responses: AgentMessageWithAwareness[], config: ConcurrentConfig): AgentMessageWithAwareness[]`
  - Keyword similarity > 0.6 → merge responses into one with "agreed" prefix
  - If responses have opposing intents (support vs attack on same target) → mark as clash
- `addMentionLinks(response: AgentMessageWithAwareness, socialGraph: SocialRelation[], config: ConcurrentConfig): AgentMessageWithAwareness`
  - With probability `mentionThreshold`, add a mention to an ally or opponent
  - Respect `mentionCooldown` per agent pair

### 2b.2 Modify `server/src/engine/debate-engine.ts`

Integration points:
1. Import room awareness modules
2. Add `socialGraph`, `roomEvents`, `selfDiscussionTurns` to engine state
3. After `init()`: call `createInitialRelations()`
4. In `processUserMessage()` step 8 (after generating primary agent response):
   - Call `selectConcurrentAgents()` to find additional responders
   - If concurrent agents exist: generate their responses in parallel with `Promise.all`
   - Call `resolveCollisions()` on all responses
   - Emit staggered events
5. In `processUserMessageStream()`: yield `agent_thinking` chunk before generating each concurrent agent
6. After each agent turn: call `updateSocialGraph()` based on response intent
7. Track `selfDiscussionTurns` — increment when agents talk to each other, reset when user sends message
8. Add new result type to `TurnResult`: `type: 'concurrent'` with `messages: AgentMessageWithAwareness[]`

### 2b.3 Modify `server/src/engine/prompts.ts`

1. Add `roomContext?: RoomContext` to `PromptContext` interface
2. In `buildSystemPrompt()`: if `roomContext` exists, append the formatted room context block
3. Update `buildTurnPrompt()`: include mention/reply instructions when room awareness is active
4. Update `parseLLMResponse()`: parse `mentions`, `replyTo`, and `intent` fields from LLM response

### 2b.4 Update `server/src/engine/index.ts`
Add barrel exports for new modules.

---

## PHASE 3: WebSocket & Service Integration

### 3.1 Modify `server/src/websocket/websocket.gateway.ts`

Add 4 new server→client events:
1. `room_update` — emitted when social graph or participants change
2. `agent_thinking` — emitted when concurrent agents start generating
3. `agent_mention` — emitted when agent mentions another
4. `clash_agents` — emitted when two agents clash

In `handleMessage()`: after engine processes message, emit room awareness events from TurnResult.

### 3.2 Modify `server/src/debate/debate.service.ts`

1. Add RoomRelation and RoomEvent repositories via `@InjectRepository`
2. In `startDebate()`: initialize room relations for all agent pairs
3. In `sendMessage()`/`processTurn()`: persist room events
4. Add `getRoomContext(debateId: string): RoomContext` method
5. Add `getSocialGraph(debateId: string): SocialRelation[]` method

### 3.3 Modify `server/src/debate/debate.module.ts`

1. Add `RoomRelation` and `RoomEvent` entities to `TypeOrmModule.forFeature()`

---

## PHASE 4: Mobile Frontend

### 4.1 Update `mobile/src/types/index.ts`

Add new types:
```typescript
// Room Awareness types
export interface SocialRelation {
  source: string;
  target: string;
  type: 'ally' | 'neutral' | 'opponent';
  strength: number;
}

export interface RoomEvent {
  type: string;
  agents: string[];
  turn: number;
  description?: string;
}

export interface RoomContext {
  participants: Participant[];
  socialGraph: SocialRelation[];
  activeTopic: string;
  recentEvents: RoomEvent[];
}

export interface Participant {
  id: string;
  name: string;
  role: 'user' | 'agent';
  mode: 'ally' | 'neutral' | 'opponent';
  tension: number;
  isThinking: boolean;
}

// Extend DebateMessage with awareness fields
export interface DebateMessage {
  // ... existing fields ...
  mentions?: string[];
  replyTo?: string;
  intent?: 'support' | 'attack' | 'question' | 'neutral' | 'pivot';
}

// New WS event types
export interface AgentThinkingEvent {
  agents: string[];
}
export interface AgentMentionEvent {
  source: string;
  target: string;
  message: string;
}
export interface ClashAgentsEvent {
  agent1: string;
  agent2: string;
  topic: string;
}
export interface RoomUpdateEvent {
  participants: Participant[];
  socialGraph: SocialRelation[];
}
```

### 4.2 Create `mobile/src/store/roomStore.ts`

Zustand store for room awareness state:
```typescript
interface RoomStore {
  socialGraph: SocialRelation[];
  roomEvents: RoomEvent[];
  thinkingAgents: string[];
  mentionCooldowns: Map<string, number>;

  setSocialGraph: (graph: SocialRelation[]) => void;
  addRoomEvent: (event: RoomEvent) => void;
  setThinkingAgents: (agents: string[]) => void;
  updateRelation: (source: string, target: string, strength: number) => void;
  resetRoom: () => void;
}
```

### 4.3 Modify `mobile/src/hooks/useDebateSocket.ts`

Add event listeners for:
- `room_update` → update roomStore
- `agent_thinking` → set thinkingAgents
- `agent_mention` → show mention animation
- `clash_agents` → trigger clash animation

### 4.4 Create `mobile/src/components/ThinkingIndicators.tsx`

Component showing multiple agent typing indicators:
- Display "Skeptic is thinking... 💭" + "CEO is thinking... 💭" in a compact row
- Animated dots using React Native Animated API
- Remove indicator when agent message arrives

### 4.5 Create `mobile/src/components/MentionHighlight.tsx`

Component for rendering @mentions in chat messages:
- Parse `@AgentName` from message text
- Highlight with agent's color (based on alignment)
- Tappable to scroll to that agent's last message

### 4.6 Modify `mobile/src/store/debateStore.ts`

- Import roomStore
- In `addTurn()`: if turn has mentions, add room event
- Track thinking agents state

---

## Key Constraints
- Use existing code patterns (TypeORM decorators, Zustand create, socket.io events)
- Server namespace is `/ws`
- Mobile uses socket.io-client with `io(\`${SOCKET_URL}/ws\`)`
- All engine modules are pure TypeScript (no NestJS DI)
- DebateEngine is instantiated by DebateService, not via DI
- Existing LLM client interface: `LLMClient` with `complete(prompt, messages)` method
- Existing response parser: `parseLLMResponse(raw)` returns `{ message, emotion, targets, argumentStrength }`
