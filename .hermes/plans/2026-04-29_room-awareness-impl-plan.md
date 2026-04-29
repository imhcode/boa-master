# Room Awareness & Social Interaction — Implementation Plan (§34 CLAUDE.md)

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Implement Room Awareness & Social Interaction system end-to-end — agents become aware of each other, can mention/reply, think concurrently (max 2), and form social relationships tracked in DB.

**Architecture:** 
- **DB Layer:** New `room_relations` and `room_events` tables (TypeORM entities) to persist social graph and room event log.
- **Engine Layer:** New `room-awareness.ts` module that builds RoomContext, manages social graph in memory, and provides mention/reply decision logic. New `concurrent-resolver.ts` for parallel agent generation with collision detection. Integration into `DebateEngine` and `prompts.ts` for room context injection.
- **WebSocket Layer:** New events (`room_update`, `agent_thinking`, `agent_mention`, `clash_agents`, `coalition_signal`) emitted through existing gateway.
- **Mobile Layer:** New store slice `roomStore.ts` for social graph state, new UI components (MentionBadge, SocialGraphIndicator, AgentThinkingIndicator), update `ChatMessage` to show reply chains and mentions.

**Tech Stack:** NestJS (server), TypeORM + PostgreSQL (DB), Socket.IO (realtime), Zustand (mobile state), React Native + Reanimated (mobile UI)

**Files to create/modify summary:**
- CREATE: 14 new files
- MODIFY: 9 existing files

---

## Phase 1: Database Layer (room_relations + room_events)

### Task 1.1: Create RoomRelation entity

**Objective:** Persist social relations between room participants (agent↔agent, agent↔user).

**Files:**
- Create: `server/src/entities/room-relation.entity.ts`

**Step 1: Write entity**

```typescript
// server/src/entities/room-relation.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';
import { Debate } from './debate.entity';
import { Agent } from './agent.entity';

@Entity('room_relations')
@Unique(['debate_id', 'source_agent_id', 'target_agent_id'])
export class RoomRelation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debate_id: string;

  @Column({ type: 'uuid' })
  source_agent_id: string;

  @Column({ type: 'uuid', nullable: true })
  target_agent_id: string | null; // null = user

  @Column({
    type: 'enum',
    enum: ['ally', 'neutral', 'opponent'],
    name: 'relation_type',
    default: 'neutral',
  })
  relation_type: 'ally' | 'neutral' | 'opponent';

  @Column({ type: 'int', default: 0 })
  strength: number; // -100 to +100

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @ManyToOne(() => Debate, (debate) => debate.id)
  debate: Debate;

  @ManyToOne(() => Agent, (agent) => agent.id)
  source_agent: Agent;

  @ManyToOne(() => Agent, { nullable: true })
  target_agent: Agent | null;
}
```

**Step 2: Register in entities index**

Modify: `server/src/entities/index.ts` — add:
```typescript
export { RoomRelation } from './room-relation.entity';
```

**Step 3: Verify DB migration**

Run: `cd /media/fiqi/WORK/projectsm/by-one-ayo/server && npx typeorm migration:generate -n AddRoomRelations`
Expected: Migration file created

**Step 4: Commit**

```
feat(db): add room_relations entity for social graph persistence
```

---

### Task 1.2: Create RoomEvent entity

**Objective:** Persist room events log (mentions, clashes, coalitions, replies).

**Files:**
- Create: `server/src/entities/room-event.entity.ts`

**Step 1: Write entity**

```typescript
// server/src/entities/room-event.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
} from 'typeorm';
import { Debate } from './debate.entity';
import { Agent } from './agent.entity';

export type RoomEventType =
  | 'mention'
  | 'reply'
  | 'clash_agents'
  | 'coalition_signal'
  | 'ally_forming'
  | 'intervention'
  | 'silent_agreement';

@Entity('room_events')
export class RoomEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  debate_id: string;

  @Column({ type: 'int' })
  turn: number;

  @Column({
    type: 'enum',
    enum: [
      'mention', 'reply', 'clash_agents',
      'coalition_signal', 'ally_forming',
      'intervention', 'silent_agreement',
    ],
    name: 'event_type',
  })
  event_type: RoomEventType;

  @Column({ type: 'uuid' })
  source_agent_id: string;

  @Column({ type: 'uuid', nullable: true })
  target_agent_id: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @ManyToOne(() => Debate, (debate) => debate.id)
  debate: Debate;

  @ManyToOne(() => Agent, (agent) => agent.id)
  source_agent: Agent;

  @ManyToOne(() => Agent, { nullable: true })
  target_agent: Agent | null;
}
```

**Step 2: Register in entities index**

Modify: `server/src/entities/index.ts` — add:
```typescript
export { RoomEvent } from './room-event.entity';
```

**Step 3: Commit**

```
feat(db): add room_events entity for room event log
```

---

### Task 1.3: Create RoomRepository with helper methods

**Objective:** Provide TypeORM repository helpers for social graph CRUD.

**Files:**
- Create: `server/src/debate/room.repository.ts`

**Step 1: Write repository**

```typescript
// server/src/debate/room.repository.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RoomRelation } from '../entities/room-relation.entity';
import { RoomEvent, RoomEventType } from '../entities/room-event.entity';

@Injectable()
export class RoomRepository {
  constructor(
    @InjectRepository(RoomRelation)
    private readonly relationRepo: Repository<RoomRelation>,
    @InjectRepository(RoomEvent)
    private readonly eventRepo: Repository<RoomEvent>,
  ) {}

  // ── Relations ──

  async getRelations(debateId: string): Promise<RoomRelation[]> {
    return this.relationRepo.find({ where: { debate_id: debateId } });
  }

  async getRelation(
    debateId: string,
    sourceAgentId: string,
    targetAgentId: string | null,
  ): Promise<RoomRelation | null> {
    return this.relationRepo.findOne({
      where: {
        debate_id: debateId,
        source_agent_id: sourceAgentId,
        target_agent_id: targetAgentId,
      },
    });
  }

  async upsertRelation(
    debateId: string,
    sourceAgentId: string,
    targetAgentId: string | null,
    updates: { relation_type?: string; strength?: number },
  ): Promise<RoomRelation> {
    const existing = await this.getRelation(debateId, sourceAgentId, targetAgentId);

    if (existing) {
      Object.assign(existing, updates);
      return this.relationRepo.save(existing);
    }

    const created = this.relationRepo.create({
      debate_id: debateId,
      source_agent_id: sourceAgentId,
      target_agent_id: targetAgentId,
      relation_type: updates.relation_type ?? 'neutral',
      strength: updates.strength ?? 0,
    });
    return this.relationRepo.save(created);
  }

  async initRelationsForDebate(
    debateId: string,
    agentIds: string[],
  ): Promise<void> {
    // Create agent↔agent and agent↔user relations
    const relations: Partial<RoomRelation>[] = [];

    for (const sourceId of agentIds) {
      // Agent → User (target = null)
      relations.push({
        debate_id: debateId,
        source_agent_id: sourceId,
        target_agent_id: null,
        relation_type: 'neutral',
        strength: 0,
      });

      // Agent → other agents
      for (const targetId of agentIds) {
        if (sourceId === targetId) continue;
        relations.push({
          debate_id: debateId,
          source_agent_id: sourceId,
          target_agent_id: targetId,
          relation_type: 'neutral',
          strength: 0,
        });
      }
    }

    await this.relationRepo.save(
      this.relationRepo.create(relations),
    );
  }

  // ── Events ──

  async logEvent(event: {
    debateId: string;
    turn: number;
    eventType: RoomEventType;
    sourceAgentId: string;
    targetAgentId?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<RoomEvent> {
    const created = this.eventRepo.create({
      debate_id: event.debateId,
      turn: event.turn,
      event_type: event.eventType,
      source_agent_id: event.sourceAgentId,
      target_agent_id: event.targetAgentId ?? null,
      metadata: event.metadata ?? null,
    });
    return this.eventRepo.save(created);
  }

  async getRecentEvents(
    debateId: string,
    limit: number = 10,
  ): Promise<RoomEvent[]> {
    return this.eventRepo.find({
      where: { debate_id: debateId },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }
}
```

**Step 2: Commit**

```
feat(db): add RoomRepository for social graph and room event persistence
```

---

## Phase 2: Engine Layer — Room Awareness Core

### Task 2.1: Create Room Awareness types

**Objective:** Define all TypeScript types for Room Context, Social Graph, and Room Events as specified in §34.1-34.4 of CLAUDE.md.

**Files:**
- Create: `server/src/engine/room-awareness.types.ts`

**Step 1: Write types**

```typescript
// server/src/engine/room-awareness.types.ts

// ── §34.1 Room Context ──

export interface RoomContext {
  participants: Participant[];
  socialGraph: SocialRelation[];
  activeTopic: string;
  recentEvents: RoomEvent[];
  selfDiscussionTurns: number; // how many turns agents have been talking to each other without user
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
  source: string;   // agent name
  target: string;   // agent name or 'user'
  type: 'ally' | 'neutral' | 'opponent';
  strength: number; // -100 to +100
}

export type RoomEventType =
  | 'clash'
  | 'ally_up'
  | 'mention'
  | 'coalition_forming'
  | 'tension_spike';

export interface RoomEvent {
  type: RoomEventType;
  agents: string[];
  turn: number;
  metadata?: Record<string, unknown>;
}

// ── §34.2 Mention & Reply ──

export interface AgentMessage {
  role: string;
  message: string;
  replyTo?: string;        // message ID that was replied to
  mentions?: string[];     // ["Skeptic", "CEO"]
  intent: 'support' | 'attack' | 'question' | 'neutral' | 'pivot';
  targets: string[];       // who this message is directed at
}

// ── §34.3 Concurrent Config ──

export interface ConcurrentConfig {
  maxSimultaneous: number;          // max 2 agents thinking at once
  staggerDelay: [number, number];   // ms between concurrent messages [min, max]
  collisionResolution: boolean;     // deduplicate conflicting responses
  mentionProbability: number;       // 0-1 probability of mentioning another agent
  replyProbability: number;         // 0-1 probability of replying to specific message
  maxSelfDiscussionTurns: number;   // max turns agents talk without user involvement
  mentionCooldown: number;          // ms cooldown per agent pair for mentions
}

export const DEFAULT_CONCURRENT_CONFIG: ConcurrentConfig = {
  maxSimultaneous: 2,
  staggerDelay: [300, 1500],
  collisionResolution: true,
  mentionProbability: 0.6,
  replyProbability: 0.4,
  maxSelfDiscussionTurns: 2,
  mentionCooldown: 5000,
};

// ── §34.4 Room Event Types (extended) ──

export type DetailedRoomEventType =
  | 'agent_mention'
  | 'agent_reply'
  | 'ally_forming'
  | 'clash_between_agents'
  | 'coalition_signal'
  | 'silent_agreement'
  | 'intervention';

export interface DetailedRoomEvent {
  type: DetailedRoomEventType;
  source: string;
  target?: string;
  message?: string;
  turn: number;
  metadata?: Record<string, unknown>;
}

// ── Collision Resolution ──

export interface ConcurrentAgentResult {
  agentId: string;
  agentName: string;
  response: {
    message: string;
    emotion: string;
    targets: string[];
    argumentStrength: 'strong' | 'medium' | 'weak';
    mentions?: string[];
    replyTo?: string;
    intent?: string;
    raw: string;
  };
  wasCollisionResolved: boolean;
  collisionAction?: 'deduplicated' | 'one_attacks_one_supports' | 'merged';
}
```

**Step 2: Commit**

```
feat(engine): add Room Awareness types (§34.1-34.4)
```

---

### Task 2.2: Create Social Graph Manager

**Objective:** In-memory social graph that tracks relationships between agents and user, with methods to update relations based on events.

**Files:**
- Create: `server/src/engine/social-graph.ts`

**Step 1: Write social graph manager**

```typescript
// server/src/engine/social-graph.ts
import type { SocialRelation, DetailedRoomEvent, DetailedRoomEventType } from './room-awareness.types';
import { clamp } from './types';

/**
 * In-memory social graph manager.
 * Tracks relationships between agents and user.
 * Pure functions — no DB side effects.
 */

export interface SocialGraphState {
  relations: Map<string, SocialRelation>; // key: "source→target"
  mentionCooldowns: Map<string, number>;  // key: "source→target", value: timestamp
  selfDiscussionTurns: number;            // consecutive turns without user
}

export function createSocialGraph(agentNames: string[]): SocialGraphState {
  const relations = new Map<string, SocialRelation>();

  // Agent → User relations
  for (const name of agentNames) {
    relations.set(`${name}→user`, {
      source: name,
      target: 'user',
      type: 'neutral',
      strength: 0,
    });
  }

  // Agent → Agent relations
  for (let i = 0; i < agentNames.length; i++) {
    for (let j = 0; j < agentNames.length; j++) {
      if (i === j) continue;
      relations.set(`${agentNames[i]}→${agentNames[j]}`, {
        source: agentNames[i],
        target: agentNames[j],
        type: 'neutral',
        strength: 0,
      });
    }
  }

  return { relations, mentionCooldowns: new Map(), selfDiscussionTurns: 0 };
}

export function getRelation(
  state: SocialGraphState,
  source: string,
  target: string,
): SocialRelation {
  return state.relations.get(`${source}→${target}`) ?? {
    source,
    target,
    type: 'neutral',
    strength: 0,
  };
}

export function getAllRelations(state: SocialGraphState): SocialRelation[] {
  return Array.from(state.relations.values());
}

export function boostRelation(
  state: SocialGraphState,
  source: string,
  target: string,
  delta: number,
): void {
  const key = `${source}→${target}`;
  const existing = state.relations.get(key);
  const newStrength = clamp(
    (existing?.strength ?? 0) + delta,
    -100,
    100,
  );
  const newType = newStrength > 40 ? 'ally' as const
    : newStrength < -40 ? 'opponent' as const
    : 'neutral' as const;

  state.relations.set(key, {
    source,
    target,
    type: newType,
    strength: newStrength,
  });
}

export function canMention(
  state: SocialGraphState,
  source: string,
  target: string,
  cooldownMs: number,
): boolean {
  const key = `${source}→${target}`;
  const lastMention = state.mentionCooldowns.get(key) ?? 0;
  return Date.now() - lastMention > cooldownMs;
}

export function markMention(
  state: SocialGraphState,
  source: string,
  target: string,
): void {
  state.mentionCooldowns.set(`${source}→${target}`, Date.now());
}

export function resetSelfDiscussionTurns(state: SocialGraphState): void {
  state.selfDiscussionTurns = 0;
}

export function incrementSelfDiscussionTurns(state: SocialGraphState): number {
  state.selfDiscussionTurns++;
  return state.selfDiscussionTurns;
}

/**
 * Check if two agents are forming an alliance (both relations positive).
 */
export function checkAllyForming(
  state: SocialGraphState,
  agent1: string,
  agent2: string,
): boolean {
  const r1 = getRelation(state, agent1, agent2);
  const r2 = getRelation(state, agent2, agent1);
  return r1.strength > 30 && r2.strength > 30;
}

/**
 * Check if two agents are in conflict (at least one relation very negative).
 */
export function checkAgentClash(
  state: SocialGraphState,
  agent1: string,
  agent2: string,
): boolean {
  const r1 = getRelation(state, agent1, agent2);
  const r2 = getRelation(state, agent2, agent1);
  return r1.strength < -30 || r2.strength < -30;
}

/**
 * Update social graph based on a room event.
 * Returns the list of relation changes for persistence.
 */
export function applyRoomEvent(
  state: SocialGraphState,
  event: DetailedRoomEvent,
): SocialRelation[] {
  const changes: SocialRelation[] = [];

  switch (event.type) {
    case 'agent_mention': {
      const intent = event.metadata?.intent as string;
      if (intent === 'support') {
        boostRelation(state, event.source, event.target ?? 'user', +5);
      } else if (intent === 'attack') {
        boostRelation(state, event.source, event.target ?? 'user', -8);
      }
      if (event.target) {
        markMention(state, event.source, event.target);
      }
      break;
    }

    case 'ally_forming': {
      const agents = event.metadata?.agents as string[] ?? [];
      for (let i = 0; i < agents.length; i++) {
        for (let j = 0; j < agents.length; j++) {
          if (i !== j) {
            boostRelation(state, agents[i], agents[j], +10);
          }
        }
      }
      break;
    }

    case 'coalition_signal': {
      const agents = event.metadata?.agents as string[] ?? [];
      for (const agent of agents) {
        boostRelation(state, agent, 'user', -5);
      }
      break;
    }

    case 'clash_between_agents': {
      const agents = event.metadata?.agents as string[] ?? [];
      if (agents.length >= 2) {
        boostRelation(state, agents[0], agents[1], -8);
        boostRelation(state, agents[1], agents[0], -8);
      }
      break;
    }

    case 'intervention': {
      if (event.target) {
        boostRelation(state, event.source, event.target, -5);
      }
      break;
    }

    case 'silent_agreement': {
      if (event.target) {
        boostRelation(state, event.source, event.target, +3);
      }
      break;
    }
  }

  // Collect changed relations
  if (event.target) {
    changes.push(getRelation(state, event.source, event.target));
  }

  return changes;
}

/**
 * Export social graph to RoomRelation format for DB persistence.
 */
export function exportForPersistence(
  state: SocialGraphState,
): Array<{
  source: string;
  target: string;
  type: string;
  strength: number;
}> {
  return Array.from(state.relations.values()).map(r => ({
    source: r.source,
    target: r.target,
    type: r.type,
    strength: r.strength,
  }));
}
```

**Step 2: Commit**

```
feat(engine): add SocialGraph in-memory manager
```

---

### Task 2.3: Create Room Context Builder

**Objective:** Build RoomContext snapshot from current engine state + social graph, formatted for injection into LLM system prompts.

**Files:**
- Create: `server/src/engine/room-context.ts`

**Step 1: Write room context builder**

```typescript
// server/src/engine/room-context.ts
import type { AgentState, UserState, SessionState } from '../types/debate.types';
import type {
  RoomContext,
  SocialRelation,
  Participant,
  RoomEvent,
} from './room-awareness.types';
import type { SocialGraphState } from './social-graph';
import { getRelation, getAllRelations } from './social-graph';
import { classifyAlignment } from './types';

/**
 * Build a RoomContext snapshot from current engine state + social graph.
 * This snapshot is injected into LLM prompts.
 */
export function buildRoomContext(
  agents: AgentState[],
  user: UserState,
  session: SessionState,
  topic: string,
  socialGraph: SocialGraphState,
  recentRoomEvents: RoomEvent[],
  thinkingAgents: Set<string> = new Set(),
): RoomContext {
  // Build participants
  const participants: Participant[] = [
    {
      id: 'user',
      name: 'User',
      role: 'user',
      mode: 'neutral', // user doesn't have alignment mode
      tension: 0,
      isThinking: false,
    },
    ...agents.map(a => ({
      id: a.id,
      name: a.name,
      role: 'agent' as const,
      mode: a.mode,
      tension: a.tension,
      isThinking: thinkingAgents.has(a.id),
    })),
  ];

  // Build social graph (only include relations with non-zero strength)
  const allRelations = getAllRelations(socialGraph);
  const socialGraphFiltered: SocialRelation[] = allRelations.filter(
    r => r.strength !== 0,
  );

  return {
    participants,
    socialGraph: socialGraphFiltered,
    activeTopic: topic,
    recentEvents: recentRoomEvents.slice(-5),
    selfDiscussionTurns: socialGraph.selfDiscussionTurns,
  };
}

/**
 * Format RoomContext as a string block for LLM system prompt injection.
 * This is what gets appended to each agent's system prompt.
 */
export function formatRoomContextForPrompt(
  roomContext: RoomContext,
  agentName: string,
  config: { mentionProbability: number; replyProbability: number },
): string {
  const self = roomContext.participants.find(p => p.name === agentName);
  const others = roomContext.participants.filter(p => p.name !== agentName);

  // Build participant status lines
  const participantLines = others.map(p => {
    const emoji = p.role === 'user' ? '👤' : '🤖';
    const modeEmoji = p.mode === 'ally' ? '🤝' : p.mode === 'opponent' ? '⚔️' : '⚖️';
    const tensionEmoji = p.tension >= 70 ? '🔥' : p.tension >= 30 ? '😤' : '😊';
    const thinking = p.isThinking ? ' 💭' : '';
    return `  ${emoji} ${p.name} [${p.mode}${modeEmoji} tension:${p.tension}${tensionEmoji}${thinking}]`;
  });

  // Build social graph lines (only for non-zero)
  const graphLines = roomContext.socialGraph
    .filter(r => r.source === agentName && r.strength !== 0)
    .map(r => {
      const arrow = r.strength > 0 ? '→🤝' : '→⚔️';
      return `  ${r.source} ${arrow} ${r.target} (${r.strength > 0 ? '+' : ''}${r.strength})`;
    });

  // Recent events
  const eventLines = roomContext.recentEvents.map(e => {
    const agents = e.agents.join(', ');
    return `  [Turn ${e.turn}] ${e.type}: ${agents}`;
  });

  // Self-discussion warning
  const selfDiscussionWarning = roomContext.selfDiscussionTurns >= 1
    ? `\n⚠️ Agents have been discussing among themselves for ${roomContext.selfDiscussionTurns} turns without user input. Prioritize addressing the user.`
    : '';

  const parts = [
    `\n## Room Context (Live)`,
    `\n### Participants`,
    ...participantLines,
  ];

  if (graphLines.length > 0) {
    parts.push(`\n### Your Social Connections`);
    ...graphLines;
  }

  if (eventLines.length > 0) {
    parts.push(`\n### Recent Room Events`);
    ...eventLines;
  }

  if (selfDiscussionWarning) {
    parts.push(selfDiscussionWarning);
  }

  // Mention/reply instructions
  parts.push(
    `\n### Interaction Rules`,
    `- You MAY mention other participants by name using @name`,
    `- You MAY reply to specific arguments`,
    `- Probability of mentioning another agent: ${Math.round(config.mentionProbability * 100)}%`,
    `- Probability of replying to a specific message: ${Math.round(config.replyProbability * 100)}%`,
    `- If you mention someone, include them in your "targets" array`,
  );

  return parts.join('\n');
}
```

**Step 2: Commit**

```
feat(engine): add RoomContext builder and prompt formatter
```

---

### Task 2.4: Create Concurrent Agent Resolver

**Objective:** Handle parallel agent generation (max 2 simultaneously) with collision detection and deduplication.

**Files:**
- Create: `server/src/engine/concurrent-resolver.ts`

**Step 1: Write concurrent resolver**

```typescript
// server/src/engine/concurrent-resolver.ts
import type { AgentState } from '../types/debate.types';
import type {
  ConcurrentConfig,
  ConcurrentAgentResult,
  DetailedRoomEvent,
} from './room-awareness.types';
import { DEFAULT_CONCURRENT_CONFIG } from './room-awareness.types';
import type { SocialGraphState } from './social-graph';
import { canMention, markMention, checkAgentClash, getRelation } from './social-graph';
import { clamp } from './types';

/**
 * Select which agents should respond to a user message.
 * Rules:
 * - Mentioned agents get priority
 * - High tension agents are likely to react
 * - Low tension allies may stay silent
 * - Max 2 agents respond simultaneously
 */
export function selectRespondingAgents(
  agents: AgentState[],
  mentionedAgentIds: string[],
  maxSimultaneous: number = DEFAULT_CONCURRENT_CONFIG.maxSimultaneous,
): AgentState[] {
  const scored: Array<{ agent: AgentState; score: number }> = [];

  for (const agent of agents) {
    let score = 0;

    // Mentioned → highest priority
    if (mentionedAgentIds.includes(agent.id)) {
      score += 100;
    }

    // Tension-based likelihood
    score += agent.tension * 0.5;

    // Aggressive agents more likely to respond
    score += agent.config.aggressiveness * 20;

    // Opponents more likely than allies
    if (agent.mode === 'opponent') score += 15;
    else if (agent.mode === 'neutral') score += 5;
    // Allies less likely (they agree, don't need to say much)
    else score -= 10;

    // Patience: patient agents wait more
    score -= agent.config.patience * 10;

    scored.push({ agent, score });
  }

  // Sort by score descending, take top N
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxSimultaneous).map(s => s.agent);
}

/**
 * Resolve collisions between concurrent agent responses.
 * Checks if responses conflict, deduplicates, or adjusts.
 */
export function resolveCollisions(
  results: ConcurrentAgentResult[],
  socialGraph: SocialGraphState,
): {
  resolved: ConcurrentAgentResult[];
  events: DetailedRoomEvent[];
} {
  const events: DetailedRoomEvent[] = [];

  if (results.length <= 1) {
    return { resolved: results, events };
  }

  // Check for similar arguments (simple heuristic: shared keywords)
  const r1 = results[0];
  const r2 = results[1];

  const similarity = calculateSimilarity(
    r1.response.message,
    r2.response.message,
  );

  if (similarity > 0.6) {
    // High similarity → deduplicate, keep the stronger one
    const stronger = r1.response.argumentStrength === 'strong' ? r1 : r2;
    const weaker = stronger === r1 ? r2 : r1;

    events.push({
      type: 'silent_agreement',
      source: weaker.agentName,
      target: stronger.agentName,
      turn: 0, // will be set by caller
      metadata: { similarity: Math.round(similarity * 100) },
    });

    return {
      resolved: [stronger],
      events,
    };
  }

  // Check if both agents are attacking the same target → conflict
  const r1Intent = r1.response.intent ?? 'neutral';
  const r2Intent = r2.response.intent ?? 'neutral';
  const r1Targets = r1.response.targets ?? [];
  const r2Targets = r2.response.targets ?? [];
  const sharedTargets = r1Targets.filter(t => r2Targets.includes(t));

  if (r1Intent === 'attack' && r2Intent === 'attack' && sharedTargets.length > 0) {
    // Both attacking same target → one attacks, one supports
    // Check social graph to decide
    const relation = getRelation(socialGraph, r1.agentName, r2.agentName);

    if (relation.strength < -20) {
      // They don't like each other → one pivots to attack the other
      r2.response.intent = 'counter_agent';
      r2.response.targets = [r1.agentName];
      r2.wasCollisionResolved = true;
      r2.collisionAction = 'one_attacks_one_supports';

      events.push({
        type: 'clash_between_agents',
        source: r2.agentName,
        target: r1.agentName,
        turn: 0,
        metadata: { agents: [r1.agentName, r2.agentName], topic: sharedTargets[0] },
      });
    } else {
      // They get along → merge into coordinated attack
      r2.response.intent = 'support';
      r2.wasCollisionResolved = true;
      r2.collisionAction = 'merged';

      events.push({
        type: 'coalition_signal',
        source: r1.agentName,
        target: r2.agentName,
        turn: 0,
        metadata: { agents: [r1.agentName, r2.agentName] },
      });
    }
  }

  // Check for mention events
  for (const result of results) {
    const mentions = result.response.mentions ?? [];
    for (const mention of mentions) {
      if (canMention(socialGraph, result.agentName, mention, DEFAULT_CONCURRENT_CONFIG.mentionCooldown)) {
        markMention(socialGraph, result.agentName, mention);
        events.push({
          type: 'agent_mention',
          source: result.agentName,
          target: mention,
          turn: 0,
          metadata: { intent: result.response.intent },
        });
      }
    }
  }

  return { resolved: results, events };
}

/**
 * Simple keyword-based similarity (0-1).
 * Good enough for collision detection — not for semantic analysis.
 */
function calculateSimilarity(text1: string, text2: string): number {
  const words1 = new Set(text1.toLowerCase().split(/\s+/));
  const words2 = new Set(text2.toLowerCase().split(/\s+/));

  if (words1.size === 0 && words2.size === 0) return 1;
  if (words1.size === 0 || words2.size === 0) return 0;

  let intersection = 0;
  for (const word of words1) {
    if (words2.has(word)) intersection++;
  }

  const union = words1.size + words2.size - intersection;
  return intersection / union;
}

/**
 * Generate stagger delay between concurrent messages.
 */
export function getStaggerDelay(
  config: ConcurrentConfig = DEFAULT_CONCURRENT_CONFIG,
): number {
  const [min, max] = config.staggerDelay;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
```

**Step 2: Commit**

```
feat(engine): add ConcurrentAgentResolver for parallel generation
```

---

### Task 2.5: Integrate Room Awareness into DebateEngine

**Objective:** Wire RoomContext, SocialGraph, and ConcurrentResolver into the existing DebateEngine class.

**Files:**
- Modify: `server/src/engine/debate-engine.ts`

**Step 1: Add imports and properties**

At the top of debate-engine.ts, add imports:

```typescript
import type { RoomContext, ConcurrentConfig, DetailedRoomEvent } from './room-awareness.types';
import { DEFAULT_CONCURRENT_CONFIG } from './room-awareness.types';
import { createSocialGraph, type SocialGraphState, boostRelation, applyRoomEvent, resetSelfDiscussionTurns, incrementSelfDiscussionTurns } from './social-graph';
import { buildRoomContext, formatRoomContextForPrompt } from './room-context';
import { selectRespondingAgents, resolveCollisions, getStaggerDelay } from './concurrent-resolver';
```

Add to DebateEngine class properties:

```typescript
private socialGraph: SocialGraphState | null = null;
private thinkingAgents: Set<string> = new Set();
private roomEvents: DetailedRoomEvent[] = [];
private concurrentConfig: ConcurrentConfig = DEFAULT_CONCURRENT_CONFIG;
```

**Step 2: Initialize social graph in `init()` method**

After `this.state = createInitialState(...)`, add:

```typescript
// Initialize social graph
const agentNames = resolvedPersonas.map(p => p.name);
this.socialGraph = createSocialGraph(agentNames);
this.thinkingAgents = new Set();
this.roomEvents = [];
```

**Step 3: Modify `generateAgentResponse()` to inject RoomContext**

In the private `generateAgentResponse()` method, after building `promptContext`, add:

```typescript
// Inject room context into prompt if multi-agent mode
if (this.state.mode === 'multi' && this.socialGraph) {
  const roomContext = buildRoomContext(
    this.state.agents,
    this.state.user,
    this.state.session,
    this.state.topic,
    this.socialGraph,
    this.roomEvents,
    this.thinkingAgents,
  );

  const roomContextBlock = formatRoomContextForPrompt(
    roomContext,
    agent.name,
    this.concurrentConfig,
  );

  systemPrompt += roomContextBlock;
}
```

**Step 4: Add `processConcurrentTurns()` method**

Add new public method for multi-agent concurrent processing:

```typescript
/**
 * Process a user message with concurrent multi-agent responses.
 * Used in 'multi' mode for realistic parallel reactions.
 */
async *processConcurrentTurnsStream(
  text: string,
  typingSpeed?: number,
  action?: 'counter' | 'defend' | 'calm' | 'walk_out',
  targetAgentId?: string,
): AsyncGenerator<StreamChunk> {
  if (!this.state || !this.socialGraph) {
    throw new Error('Engine not initialized or not in multi-agent mode');
  }

  // 1. Record user message and update state (same as processUserMessage)
  this.messages.push({ role: 'user', message: text });
  resetSelfDiscussionTurns(this.socialGraph);

  // ... (reuse state update logic from processUserMessageStream)

  // 2. Select responding agents
  const mentions = this.extractMentions(text);
  const respondingAgents = selectRespondingAgents(
    this.state.agents,
    mentions.map(m => {
      const agent = this.state!.agents.find(a => a.name === m);
      return agent?.id ?? '';
    }).filter(Boolean),
    this.concurrentConfig.maxSimultaneous,
  );

  if (respondingAgents.length === 0) {
    yield { type: 'done', result: { type: 'normal', agents: this.state.agents, user: this.state.user, session: this.state.session } };
    return;
  }

  // 3. Mark agents as thinking
  for (const agent of respondingAgents) {
    this.thinkingAgents.add(agent.id);
  }

  // 4. Generate responses concurrently
  const responsePromises = respondingAgents.map(async (agent) => {
    const response = await this.generateAgentResponse(agent);
    return {
      agentId: agent.id,
      agentName: agent.name,
      response: { ...response, mentions: response.targets, intent: 'neutral' },
      wasCollisionResolved: false,
    };
  });

  const results = await Promise.all(responsePromises);

  // 5. Resolve collisions
  const { resolved, events: roomEvents } = resolveCollisions(results, this.socialGraph);
  this.roomEvents.push(...roomEvents);

  // 6. Stream results with stagger
  for (let i = 0; i < resolved.length; i++) {
    const result = resolved[i];
    const agent = this.state.agents.find(a => a.id === result.agentId)!;
    this.thinkingAgents.delete(result.agentId);

    // Emit meta
    yield { type: 'meta', agent };

    // Stream message chunks
    const messageText = result.response.message;
    const chunkSize = 4;
    for (let j = 0; j < messageText.length; j += chunkSize) {
      yield {
        type: 'text',
        chunk: messageText.slice(j, j + chunkSize),
        agentName: result.agentName,
      };
    }

    // Record in message history
    this.messages.push({
      role: 'agent',
      name: result.agentName,
      message: result.response.message,
    });

    // Update state
    this.updateAfterAgentTurn(agent, result.response);

    // Stagger delay between concurrent messages
    if (i < resolved.length - 1) {
      const delay = getStaggerDelay(this.concurrentConfig);
      await new Promise(resolve => setTimeout(resolve, delay));
    }

    // Emit done for this agent
    yield {
      type: 'done',
      result: {
        type: 'normal',
        agent,
        agents: this.state.agents,
        user: this.state.user,
        session: this.state.session,
        events: [],
        message: result.response.message,
        roomEvents: this.roomEvents.slice(-roomEvents.length),
      },
    };
  }
}
```

**Step 5: Add public getters for room state**

```typescript
getSocialGraph(): SocialGraphState | null {
  return this.socialGraph;
}

getRoomEvents(): DetailedRoomEvent[] {
  return [...this.roomEvents];
}

getThinkingAgents(): string[] {
  return Array.from(this.thinkingAgents);
}

getRoomContext(): RoomContext | null {
  if (!this.state || !this.socialGraph) return null;
  return buildRoomContext(
    this.state.agents,
    this.state.user,
    this.state.session,
    this.state.topic,
    this.socialGraph,
    this.roomEvents,
    this.thinkingAgents,
  );
}
```

**Step 6: Commit**

```
feat(engine): integrate Room Awareness into DebateEngine
```

---

### Task 2.6: Update Prompt System for Room Context

**Objective:** Update LLM response format to include `mentions`, `replyTo`, and `intent` fields. Update prompt instructions to guide agents to use mentions/replies.

**Files:**
- Modify: `server/src/engine/prompts.ts`

**Step 1: Update `buildSystemPrompt()` — add RoomContext parameter**

Add `roomContext?: string` parameter to `buildSystemPrompt` signature:

```typescript
export function buildSystemPrompt(
  persona: PersonaConfig,
  context: PromptContext,
  config: EngineConfig,
  roomContext?: string,
): string {
  // ... existing code ...

  // Before return, append room context if provided
  if (roomContext) {
    parts.push(roomContext);
  }

  return parts.join('\n');
}
```

**Step 2: Update `buildTurnPrompt()` — include mention/reply in JSON output format**

Replace the JSON output instruction in `buildTurnPrompt()`:

```typescript
// Old:
`{ "message": "your response here", "emotion": "...", "targets": [...], "argumentStrength": "..." }`

// New:
`{ "message": "your response here", "emotion": "frustrated|amused|curious|impressed|skeptical|angry|calm|excited|disappointed|neutral", "targets": ["name of agents you are addressing (empty array if addressing user only)"], "argumentStrength": "strong|medium|weak", "mentions": ["agents you mention by @name in your message (optional)"], "replyTo": "name of agent whose argument you are replying to (optional)", "intent": "support|attack|question|neutral|pivot|counter_agent" }`
```

**Step 3: Update `parseLLMResponse()` to handle new fields**

Add to the parsed response:

```typescript
// After existing parse logic, add:
mentions: parsedJson.mentions ?? [],
replyTo: parsedJson.replyTo ?? null,
intent: parsedJson.intent ?? 'neutral',
```

**Step 4: Update `AgentResponse` interface in debate-engine.ts**

```typescript
export interface AgentResponse {
  message: string;
  emotion: string;
  targets: string[];
  argumentStrength: 'strong' | 'medium' | 'weak';
  raw: string;
  mentions?: string[];
  replyTo?: string | null;
  intent?: string;
}
```

**Step 5: Commit**

```
feat(engine): update prompt system for mention/reply/intent fields
```

---

## Phase 3: WebSocket Layer

### Task 3.1: Add Room Awareness events to WebSocket Gateway

**Objective:** Emit new WS events for room updates, agent thinking status, mentions, clashes between agents, and coalition signals.

**Files:**
- Modify: `server/src/websocket/websocket.gateway.ts`

**Step 1: Add new event emitters**

Add these private methods to `WebsocketGateway`:

```typescript
// ── Room Awareness Events ──

private emitRoomUpdate(debateId: string, roomContext: any): void {
  this.server.to(debateId).emit('room_update', {
    debateId,
    participants: roomContext.participants,
    socialGraph: roomContext.socialGraph,
    recentEvents: roomContext.recentEvents,
  });
}

private emitAgentThinking(debateId: string, agents: string[]): void {
  this.server.to(debateId).emit('agent_thinking', {
    debateId,
    agents,
  });
}

private emitAgentMention(debateId: string, event: {
  source: string;
  target: string;
  message: string;
  turn: number;
}): void {
  this.server.to(debateId).emit('agent_mention', {
    debateId,
    source: event.source,
    target: event.target,
    message: event.message,
    turn: event.turn,
  });
}

private emitClashAgents(debateId: string, event: {
  agent1: string;
  agent2: string;
  topic: string;
}): void {
  this.server.to(debateId).emit('clash_agents', {
    debateId,
    agent1: event.agent1,
    agent2: event.agent2,
    topic: event.topic,
  });
}

private emitCoalitionSignal(debateId: string, event: {
  agents: string[];
}): void {
  this.server.to(debateId).emit('coalition_signal', {
    debateId,
    agents: event.agents,
  });
}
```

**Step 2: Update `streamAgentResponse()` to emit room events**

After `this.emitSpecialEvents(debateId, result.events)`, add:

```typescript
// Emit room awareness events
if (result.roomEvents && result.roomEvents.length > 0) {
  for (const re of result.roomEvents) {
    switch (re.type) {
      case 'agent_mention':
        this.emitAgentMention(debateId, {
          source: re.source,
          target: re.target ?? 'user',
          message: result.message ?? '',
          turn: result.session?.turn ?? 0,
        });
        break;
      case 'clash_between_agents':
        this.emitClashAgents(debateId, {
          agent1: re.source,
          agent2: re.target ?? '',
          topic: (re.metadata?.topic as string) ?? '',
        });
        break;
      case 'coalition_signal':
        this.emitCoalitionSignal(debateId, {
          agents: (re.metadata?.agents as string[]) ?? [re.source],
        });
        break;
    }
  }
}

// Emit room update if engine supports it
const active = this.debateService.getActiveDebate(debateId);
if (active?.engine?.getRoomContext) {
  const roomContext = active.engine.getRoomContext();
  if (roomContext) {
    this.emitRoomUpdate(debateId, roomContext);
  }
}
```

**Step 3: Commit**

```
feat(ws): add room awareness WebSocket events
```

---

### Task 3.2: Update DebateService for Room Awareness

**Objective:** Wire RoomRepository into DebateService, persist social graph on debate start and update on each turn.

**Files:**
- Modify: `server/src/debate/debate.service.ts`
- Modify: `server/src/debate/debate.module.ts`

**Step 1: Inject RoomRepository into DebateService**

```typescript
constructor(
  // ... existing deps ...
  private readonly roomRepo: RoomRepository,
) {}
```

**Step 2: Initialize room relations on debate start**

In the `startDebate()` method, after creating agents, add:

```typescript
// Initialize room relations for social graph
const agentIds = agents.map(a => a.id);
await this.roomRepo.initRelationsForDebate(debate.id, agentIds);
```

**Step 3: Persist room events after each turn**

In `processActionStream()`, after the engine yields 'done', add:

```typescript
// Persist room events
if (chunk.result?.roomEvents) {
  for (const re of chunk.result.roomEvents) {
    await this.roomRepo.logEvent({
      debateId: id,
      turn: active.engine.getSessionState()?.turn ?? 0,
      eventType: re.type,
      sourceAgentId: re.source,
      targetAgentId: re.target,
      metadata: re.metadata,
    });
  }
}

// Persist social graph changes
const socialGraph = active.engine.getSocialGraph();
if (socialGraph) {
  const exported = exportForPersistence(socialGraph);
  for (const rel of exported) {
    const sourceAgent = agents.find(a => a.name === rel.source);
    const targetAgent = rel.target === 'user' ? null : agents.find(a => a.name === rel.target);
    if (sourceAgent) {
      await this.roomRepo.upsertRelation(
        id,
        sourceAgent.id,
        targetAgent?.id ?? null,
        { relation_type: rel.type, strength: rel.strength },
      );
    }
  }
}
```

**Step 4: Register RoomRepository in DebateModule**

In `server/src/debate/debate.module.ts`:

```typescript
imports: [
  TypeOrmModule.forFeature([
    Debate, Agent, Turn, Score, RoomRelation, RoomEvent,
  ]),
],
providers: [
  DebateService,
  RoomRepository,
],
```

**Step 5: Commit**

```
feat(service): wire RoomRepository into DebateService for persistence
```

---

## Phase 4: Mobile Layer

### Task 4.1: Add Room Awareness types to mobile

**Objective:** Mirror server Room Awareness types on the mobile side.

**Files:**
- Modify: `mobile/src/types/index.ts`

**Step 1: Add new types**

```typescript
// --- Room Awareness Types ---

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
  strength: number;
}

export interface RoomEventMobile {
  type: 'clash' | 'ally_up' | 'mention' | 'coalition_forming' | 'tension_spike';
  agents: string[];
  turn: number;
}

export interface RoomState {
  participants: Participant[];
  socialGraph: SocialRelation[];
  recentEvents: RoomEventMobile[];
}

// --- Room Awareness WebSocket Events ---

export interface RoomUpdateEvent {
  debateId: string;
  participants: Participant[];
  socialGraph: SocialRelation[];
  recentEvents: RoomEventMobile[];
}

export interface AgentThinkingEvent {
  debateId: string;
  agents: string[];
}

export interface AgentMentionEvent {
  debateId: string;
  source: string;
  target: string;
  message: string;
  turn: number;
}

export interface ClashAgentsEvent {
  debateId: string;
  agent1: string;
  agent2: string;
  topic: string;
}

export interface CoalitionSignalEvent {
  debateId: string;
  agents: string[];
}
```

**Step 2: Update `DebateMessage` to include mention/reply fields**

```typescript
export interface DebateMessage {
  id: string;
  role: MessageRole;
  agentName?: string;
  message: string;
  type: MessageType;
  strength: MessageStrength;
  clash: boolean;
  timestamp: number;
  // New room awareness fields
  mentions?: string[];     // agents mentioned in this message
  replyTo?: string;        // name of agent being replied to
  intent?: string;         // support | attack | question | neutral | pivot
}
```

**Step 3: Commit**

```
feat(mobile): add Room Awareness types
```

---

### Task 4.2: Create roomStore

**Objective:** Zustand store for managing room state (social graph, participants, thinking status) on mobile.

**Files:**
- Create: `mobile/src/store/roomStore.ts`

**Step 1: Write room store**

```typescript
// mobile/src/store/roomStore.ts
import { create } from 'zustand';
import type {
  RoomState,
  Participant,
  SocialRelation,
  RoomEventMobile,
} from '../types';

interface RoomStore {
  // State
  roomState: RoomState | null;
  thinkingAgents: string[];

  // Actions
  setRoomState: (state: RoomState) => void;
  updateParticipant: (id: string, updates: Partial<Participant>) => void;
  setThinkingAgents: (agents: string[]) => void;
  addThinkingAgent: (agentId: string) => void;
  removeThinkingAgent: (agentId: string) => void;
  updateSocialRelation: (
    source: string,
    target: string,
    updates: Partial<SocialRelation>,
  ) => void;
  addRoomEvent: (event: RoomEventMobile) => void;
  resetRoom: () => void;
}

const defaultRoomState: RoomState = {
  participants: [],
  socialGraph: [],
  recentEvents: [],
};

export const useRoomStore = create<RoomStore>((set) => ({
  roomState: null,
  thinkingAgents: [],

  setRoomState: (state) => {
    set({ roomState: state });
  },

  updateParticipant: (id, updates) => {
    set((state) => {
      if (!state.roomState) return state;
      return {
        roomState: {
          ...state.roomState,
          participants: state.roomState.participants.map((p) =>
            p.id === id ? { ...p, ...updates } : p,
          ),
        },
      };
    });
  },

  setThinkingAgents: (agents) => {
    set({ thinkingAgents: agents });
  },

  addThinkingAgent: (agentId) => {
    set((state) => ({
      thinkingAgents: [...state.thinkingAgents, agentId],
    }));
  },

  removeThinkingAgent: (agentId) => {
    set((state) => ({
      thinkingAgents: state.thinkingAgents.filter((id) => id !== agentId),
    }));
  },

  updateSocialRelation: (source, target, updates) => {
    set((state) => {
      if (!state.roomState) return state;
      return {
        roomState: {
          ...state.roomState,
          socialGraph: state.roomState.socialGraph.map((r) =>
            r.source === source && r.target === target
              ? { ...r, ...updates }
              : r,
          ),
        },
      };
    });
  },

  addRoomEvent: (event) => {
    set((state) => {
      if (!state.roomState) return state;
      return {
        roomState: {
          ...state.roomState,
          recentEvents: [...state.roomState.recentEvents.slice(-9), event],
        },
      };
    });
  },

  resetRoom: () => {
    set({
      roomState: null,
      thinkingAgents: [],
    });
  },
}));
```

**Step 2: Commit**

```
feat(mobile): add roomStore for social graph state management
```

---

### Task 4.3: Update useDebateSocket for Room Awareness events

**Objective:** Handle new WS events (room_update, agent_thinking, agent_mention, clash_agents, coalition_signal) in the socket hook.

**Files:**
- Modify: `mobile/src/hooks/useDebateSocket.ts`

**Step 1: Import roomStore and new types**

```typescript
import { useRoomStore } from '../store/roomStore';
import type {
  RoomUpdateEvent,
  AgentThinkingEvent,
  AgentMentionEvent,
  ClashAgentsEvent,
  CoalitionSignalEvent,
} from '../types';
```

**Step 2: Add event listeners in the socket setup**

Inside the socket event listener registration (after existing listeners), add:

```typescript
// ── Room Awareness Events ──

socket.on('room_update', (data: RoomUpdateEvent) => {
  useRoomStore.getState().setRoomState({
    participants: data.participants,
    socialGraph: data.socialGraph,
    recentEvents: data.recentEvents,
  });
});

socket.on('agent_thinking', (data: AgentThinkingEvent) => {
  useRoomStore.getState().setThinkingAgents(data.agents);
});

socket.on('agent_mention', (data: AgentMentionEvent) => {
  // Add visual indicator — flash the mentioned agent's card
  useRoomStore.getState().addRoomEvent({
    type: 'mention',
    agents: [data.source, data.target],
    turn: data.turn,
  });
});

socket.on('clash_agents', (data: ClashAgentsEvent) => {
  useRoomStore.getState().addRoomEvent({
    type: 'clash',
    agents: [data.agent1, data.agent2],
    turn: 0,
  });
});

socket.on('coalition_signal', (data: CoalitionSignalEvent) => {
  useRoomStore.getState().addRoomEvent({
    type: 'coalition_forming',
    agents: data.agents,
    turn: 0,
  });
});
```

**Step 3: Clean up on disconnect**

In the disconnect handler, add:

```typescript
useRoomStore.getState().resetRoom();
```

**Step 4: Commit**

```
feat(mobile): handle Room Awareness WS events in useDebateSocket
```

---

### Task 4.4: Create AgentThinkingIndicator component

**Objective:** Show "Skeptic is thinking... CEO is thinking..." when multiple agents are generating concurrently.

**Files:**
- Create: `mobile/src/components/AgentThinkingIndicator.tsx`

**Step 1: Write component**

```typescript
// mobile/src/components/AgentThinkingIndicator.tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useRoomStore } from '../store/roomStore';
import { useDebateStore } from '../store/debateStore';
import { colors } from '../theme/colors';

export function AgentThinkingIndicator() {
  const thinkingAgents = useRoomStore((s) => s.thinkingAgents);
  const agents = useDebateStore((s) => s.agents);

  if (thinkingAgents.length === 0) return null;

  const thinkingNames = thinkingAgents
    .map((id) => agents.find((a) => a.id === id)?.name)
    .filter(Boolean);

  if (thinkingNames.length === 0) return null;

  return (
    <Animated.View
      entering={FadeIn.duration(300)}
      exiting={FadeOut.duration(200)}
      style={styles.container}
    >
      <View style={styles.dotContainer}>
        <View style={[styles.dot, styles.dot1]} />
        <View style={[styles.dot, styles.dot2]} />
        <View style={[styles.dot, styles.dot3]} />
      </View>
      <Text style={styles.text}>
        {thinkingNames.join(' & ')}{' '}
        {thinkingNames.length > 1 ? 'are' : 'is'} thinking...
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginHorizontal: 16,
    marginVertical: 4,
    backgroundColor: colors.surfaceVariant,
    borderRadius: 16,
    alignSelf: 'flex-start',
  },
  dotContainer: {
    flexDirection: 'row',
    marginRight: 8,
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  dot1: { opacity: 0.4 },
  dot2: { opacity: 0.7 },
  dot3: { opacity: 1 },
  text: {
    color: colors.textSecondary,
    fontSize: 13,
    fontStyle: 'italic',
  },
});
```

**Step 2: Commit**

```
feat(mobile): add AgentThinkingIndicator component
```

---

### Task 4.5: Create MentionBadge component

**Objective:** Small badge shown on chat messages that contain mentions (@Skeptic) or are replies to specific messages.

**Files:**
- Create: `mobile/src/components/MentionBadge.tsx`

**Step 1: Write component**

```typescript
// mobile/src/components/MentionBadge.tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '../theme/colors';

interface MentionBadgeProps {
  mentions?: string[];
  replyTo?: string;
}

export function MentionBadge({ mentions, replyTo }: MentionBadgeProps) {
  if ((!mentions || mentions.length === 0) && !replyTo) return null;

  return (
    <View style={styles.container}>
      {replyTo && (
        <View style={styles.badge}>
          <Text style={styles.icon}>↩️</Text>
          <Text style={styles.text}>{replyTo}</Text>
        </View>
      )}
      {mentions?.map((name) => (
        <View key={name} style={styles.badge}>
          <Text style={styles.icon}>@</Text>
          <Text style={styles.text}>{name}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${colors.primary}20`,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  icon: {
    color: colors.primary,
    fontSize: 11,
    marginRight: 2,
  },
  text: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '600',
  },
});
```

**Step 2: Commit**

```
feat(mobile): add MentionBadge component
```

---

### Task 4.6: Update ChatMessage to show mentions and reply chains

**Objective:** Integrate MentionBadge into ChatMessage, highlight mentioned agent names, show reply indicator.

**Files:**
- Modify: `mobile/src/components/ChatMessage.tsx`

**Step 1: Import MentionBadge and add mention rendering**

```typescript
import { MentionBadge } from './MentionBadge';
```

In the ChatMessage component, after the message text rendering, add:

```typescript
{/* Mention / Reply badges */}
<MentionBadge mentions={message.mentions} replyTo={message.replyTo} />
```

**Step 2: Highlight @mentions in message text**

Add a helper function:

```typescript
function highlightMentions(text: string, mentions?: string[]): React.ReactNode {
  if (!mentions || mentions.length === 0) return text;

  let result: React.ReactNode[] = [text];
  for (const name of mentions) {
    result = result.flatMap((node) => {
      if (typeof node !== 'string') return [node];
      const parts = node.split(new RegExp(`@${name}`, 'g'));
      const elements: React.ReactNode[] = [];
      parts.forEach((part, i) => {
        if (i > 0) {
          elements.push(
            <Text key={`${name}-${i}`} style={styles.mentionText}>
              @{name}
            </Text>,
          );
        }
        elements.push(part);
      });
      return elements;
    });
  }
  return result;
}
```

Add style:
```typescript
mentionText: {
  color: colors.primary,
  fontWeight: '700',
},
```

**Step 3: Commit**

```
feat(mobile): show mention badges and reply chains in ChatMessage
```

---

### Task 4.7: Create SocialGraphIndicator component

**Objective:** Compact visual showing relationships between agents (mini social graph in the header area).

**Files:**
- Create: `mobile/src/components/SocialGraphIndicator.tsx`

**Step 1: Write component**

```typescript
// mobile/src/components/SocialGraphIndicator.tsx
import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useRoomStore } from '../store/roomStore';
import { colors } from '../theme/colors';

export function SocialGraphIndicator() {
  const roomState = useRoomStore((s) => s.roomState);

  if (!roomState || roomState.socialGraph.length === 0) return null;

  // Only show non-neutral relations
  const activeRelations = roomState.socialGraph.filter(
    (r) => r.strength !== 0,
  );

  if (activeRelations.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      {activeRelations.slice(0, 6).map((rel, index) => (
        <View key={`${rel.source}-${rel.target}-${index}`} style={styles.relation}>
          <Text style={styles.source}>{rel.source}</Text>
          <Text style={[
            styles.arrow,
            rel.strength > 0 ? styles.ally : styles.opponent,
          ]}>
            {rel.strength > 0 ? '🤝' : '⚔️'}
          </Text>
          <Text style={styles.target}>{rel.target}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    maxHeight: 28,
    marginHorizontal: 16,
    marginBottom: 4,
  },
  content: {
    alignItems: 'center',
    gap: 8,
    paddingRight: 16,
  },
  relation: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${colors.surfaceVariant}80`,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  source: {
    color: colors.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  arrow: {
    fontSize: 11,
    marginHorizontal: 4,
  },
  target: {
    color: colors.textSecondary,
    fontSize: 11,
  },
  ally: {
    // Green tint handled by emoji
  },
  opponent: {
    // Red tint handled by emoji
  },
});
```

**Step 2: Commit**

```
feat(mobile): add SocialGraphIndicator component
```

---

### Task 4.8: Integrate new components into DebateScreen

**Objective:** Add AgentThinkingIndicator and SocialGraphIndicator to the debate chat screen.

**Files:**
- Modify: The main debate/chat screen (likely in `mobile/src/screens/` or wherever the debate UI is rendered)

**Step 1: Find the debate screen file**

Search for the debate screen component that renders the chat list.

**Step 2: Add imports and render**

```typescript
import { AgentThinkingIndicator } from '../components/AgentThinkingIndicator';
import { SocialGraphIndicator } from '../components/SocialGraphIndicator';
```

In the render, between the header and chat messages:

```typescript
{/* Social Graph */}
<SocialGraphIndicator />

{/* Chat Messages */}
<FlatList ... />

{/* Agent Thinking Indicator */}
<AgentThinkingIndicator />
```

**Step 3: Commit**

```
feat(mobile): integrate Room Awareness UI into DebateScreen
```

---

## Phase 5: DB Migration & Integration Testing

### Task 5.1: Generate and run TypeORM migration

**Objective:** Create migration for room_relations and room_events tables.

**Files:**
- Generated: `server/src/migrations/*.ts`

**Step 1: Generate migration**

```bash
cd /media/fiqi/WORK/projectsm/by-one-ayo/server
npx typeorm migration:generate -n AddRoomAwarenessTables
```

**Step 2: Verify migration SQL**

Check that migration creates:
- `room_relations` table with unique constraint on (debate_id, source_agent_id, target_agent_id)
- `room_events` table with proper indexes

**Step 3: Run migration**

```bash
npx typeorm migration:run
```

**Step 4: Commit**

```
feat(db): add migration for room_relations and room_events tables
```

---

### Task 5.2: Update engine tests for Room Awareness

**Objective:** Add unit tests for SocialGraph, RoomContext builder, and ConcurrentResolver.

**Files:**
- Create: `server/src/engine/__tests__/room-awareness.test.ts`

**Step 1: Write tests**

```typescript
// server/src/engine/__tests__/room-awareness.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { createSocialGraph, boostRelation, canMention, markMention, applyRoomEvent, checkAllyForming, checkAgentClash } from '../social-graph';
import { buildRoomContext, formatRoomContextForPrompt } from '../room-context';
import { selectRespondingAgents, resolveCollisions, calculateSimilarity } from '../concurrent-resolver';
import { DEFAULT_CONCURRENT_CONFIG } from '../room-awareness.types';

// Test SocialGraph
describe('SocialGraph', () => {
  let graph: ReturnType<typeof createSocialGraph>;

  beforeEach(() => {
    graph = createSocialGraph(['Skeptic', 'CEO']);
  });

  it('initializes with neutral relations', () => {
    const relations = graph.relations;
    expect(relations.size).toBe(6); // 2 agent→user + 2 agent↔agent (bidirectional)
  });

  it('boosts relation strength correctly', () => {
    boostRelation(graph, 'Skeptic', 'CEO', +20);
    const rel = graph.relations.get('Skeptic→CEO');
    expect(rel?.strength).toBe(20);
    expect(rel?.type).toBe('neutral');
  });

  it('classifies relation type by strength', () => {
    boostRelation(graph, 'Skeptic', 'CEO', +50);
    expect(graph.relations.get('Skeptic→CEO')?.type).toBe('ally');

    boostRelation(graph, 'CEO', 'Skeptic', -50);
    expect(graph.relations.get('CEO→Skeptic')?.type).toBe('opponent');
  });

  it('clamps strength to -100..100', () => {
    boostRelation(graph, 'Skeptic', 'user', +200);
    expect(graph.relations.get('Skeptic→user')?.strength).toBe(100);
  });

  it('tracks mention cooldowns', () => {
    expect(canMention(graph, 'Skeptic', 'CEO', 5000)).toBe(true);
    markMention(graph, 'Skeptic', 'CEO');
    expect(canMention(graph, 'Skeptic', 'CEO', 5000)).toBe(false);
  });

  it('detects ally forming', () => {
    boostRelation(graph, 'Skeptic', 'CEO', +40);
    boostRelation(graph, 'CEO', 'Skeptic', +40);
    expect(checkAllyForming(graph, 'Skeptic', 'CEO')).toBe(true);
  });

  it('detects agent clash', () => {
    boostRelation(graph, 'Skeptic', 'CEO', -40);
    expect(checkAgentClash(graph, 'Skeptic', 'CEO')).toBe(true);
  });
});

// Test ConcurrentResolver
describe('ConcurrentResolver', () => {
  it('selects mentioned agents with priority', () => {
    const agents = [
      { id: '1', name: 'Skeptic', tension: 30, mode: 'neutral', config: { aggressiveness: 0.5, patience: 0.5, influence_power: 0.5 }, alignment: 0, trust: 50, cooldowns: { autoAttackUntil: 0 }, hasUsedAutoAttack: false, hasUsedLastStand: false },
      { id: '2', name: 'CEO', tension: 50, mode: 'opponent', config: { aggressiveness: 0.8, patience: 0.3, influence_power: 0.9 }, alignment: -30, trust: 40, cooldowns: { autoAttackUntil: 0 }, hasUsedAutoAttack: false, hasUsedLastStand: false },
      { id: '3', name: 'Friend', tension: 10, mode: 'ally', config: { aggressiveness: 0.2, patience: 0.9, influence_power: 0.3 }, alignment: 60, trust: 80, cooldowns: { autoAttackUntil: 0 }, hasUsedAutoAttack: false, hasUsedLastStand: false },
    ] as any;

    const selected = selectRespondingAgents(agents, ['1'], 2);
    expect(selected.length).toBeLessThanOrEqual(2);
    expect(selected[0].id).toBe('1'); // Mentioned agent has priority
  });
});

// Test RoomContext builder
describe('RoomContext', () => {
  it('builds room context from engine state', () => {
    const graph = createSocialGraph(['Skeptic', 'CEO']);
    boostRelation(graph, 'Skeptic', 'CEO', -30);

    const context = buildRoomContext(
      [
        { id: '1', name: 'Skeptic', tension: 60, mode: 'opponent' } as any,
        { id: '2', name: 'CEO', tension: 40, mode: 'neutral' } as any,
      ],
      { hr: 85, hrState: 'normal', lastInputAt: Date.now(), lastArgumentStrength: 'none' } as any,
      { turn: 3, activeAgent: '1', phase: 'agent_turn', autoAttackCount: 0, userImmunityUntil: 0 } as any,
      'Test topic',
      graph,
      [],
    );

    expect(context.participants.length).toBe(3); // user + 2 agents
    expect(context.socialGraph.length).toBeGreaterThan(0);
  });

  it('formats room context for prompt', () => {
    const graph = createSocialGraph(['Skeptic']);
    const context = buildRoomContext(
      [{ id: '1', name: 'Skeptic', tension: 50, mode: 'neutral' } as any],
      { hr: 90, hrState: 'engaged', lastInputAt: Date.now(), lastArgumentStrength: 'none' } as any,
      { turn: 2, activeAgent: '1', phase: 'agent_turn', autoAttackCount: 0, userImmunityUntil: 0 } as any,
      'AI debate topic',
      graph,
      [{ type: 'mention', agents: ['Skeptic', 'CEO'], turn: 1 }],
    );

    const formatted = formatRoomContextForPrompt(context, 'Skeptic', DEFAULT_CONCURRENT_CONFIG);
    expect(formatted).toContain('Room Context');
    expect(formatted).toContain('Skeptic');
  });
});
```

**Step 2: Run tests**

```bash
cd /media/fiqi/WORK/projectsm/by-one-ayo/server
npm test -- --run engine/__tests__/room-awareness.test.ts
```

Expected: All tests PASS

**Step 3: Commit**

```
test(engine): add Room Awareness unit tests
```

---

### Task 5.3: End-to-end integration verification

**Objective:** Manual verification checklist for the full flow.

**Step 1: Start server with Docker**

```bash
cd /media/fiqi/WORK/projectsm/by-one-ayo/server
docker compose up -d
npm run start:dev
```

**Step 2: Verify DB tables exist**

```bash
docker compose exec postgres psql -U postgres -d byoneayo -c "\dt room_*"
```

Expected: `room_relations` and `room_events` tables listed.

**Step 3: Start mobile**

```bash
cd /media/fiqi/WORK/projectsm/by-one-ayo/mobile
npx expo start --clear
```

**Step 4: Test flow**

1. Start a **multi-agent debate** (3+ agents)
2. Send a message mentioning an agent by name
3. Verify:
   - [ ] `room_update` event received on mobile
   - [ ] `agent_thinking` shows multiple agents
   - [ ] AgentThinkingIndicator renders
   - [ ] SocialGraphIndicator shows in header
   - [ ] Messages arrive staggered (300-1500ms apart)
   - [ ] MentionBadge appears on messages with @mentions
   - [ ] `room_relations` populated in DB
   - [ ] `room_events` logged in DB
4. Trigger a clash (argue poorly to increase tension)
5. Verify:
   - [ ] `clash_agents` event emitted
   - [ ] Social graph updates (relation strength changes)
6. Check DB after debate:
   - [ ] `room_relations` has updated strengths
   - [ ] `room_events` has mention, clash entries

**Step 5: Final commit**

```
feat: Room Awareness & Social Interaction (§34) — end-to-end
```

---

## Summary

| Phase | Tasks | Files Created | Files Modified |
|-------|-------|--------------|----------------|
| 1. DB | 3 | `room-relation.entity.ts`, `room-event.entity.ts`, `room.repository.ts` | `entities/index.ts` |
| 2. Engine | 6 | `room-awareness.types.ts`, `social-graph.ts`, `room-context.ts`, `concurrent-resolver.ts` | `debate-engine.ts`, `prompts.ts` |
| 3. WebSocket | 2 | - | `websocket.gateway.ts`, `debate.service.ts`, `debate.module.ts` |
| 4. Mobile | 8 | `roomStore.ts`, `AgentThinkingIndicator.tsx`, `MentionBadge.tsx`, `SocialGraphIndicator.tsx` | `types/index.ts`, `useDebateSocket.ts`, `ChatMessage.tsx`, DebateScreen |
| 5. Testing | 3 | `room-awareness.test.ts` | Migration files |

**Total: ~22 tasks, 8 new files, 9 modified files**

### Risk Mitigations
- **Concurrent LLM cost 2x:** Only active in `multi` mode; single agent debates unaffected
- **Agents ignoring user:** `maxSelfDiscussionTurns: 2` forces return to user after 2 self-only turns
- **Mention spam:** `mentionProbability: 0.6` + `mentionCooldown: 5000ms` per pair
- **Collision detection:** Simple keyword similarity > 0.6 → deduplicate
