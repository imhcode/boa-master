// ============================================================
// BY ONE AYO — Room Awareness E2E Tests
// Pure function tests for social-graph, room-context,
// and concurrent-resolver modules.
// ============================================================

import {
  classifyRelation,
  getRelation,
  boostRelation,
  damageRelation,
  createInitialRelations,
  updateSocialGraph,
} from '../social-graph';
import {
  buildRoomContext,
  formatRoomContextForPrompt,
} from '../room-context';
import {
  selectConcurrentAgents,
  resolveCollisions,
  addMentionLinks,
} from '../concurrent-resolver';
import {
  DEFAULT_CONCURRENT_CONFIG,
} from '../room-awareness.types';
import type {
  SocialRelation,
  RoomEventSnapshot,
  RoomContext,
  AgentMessageWithAwareness,
  ConcurrentConfig,
} from '../room-awareness.types';
import type { AgentState, UserState, SessionState } from '../../types/debate.types';
import type { MessageHistoryItem } from '../prompts';

// ─── Test Fixtures ────────────────────────────────────────────

function makeAgent(overrides: Partial<AgentState> = {}): AgentState {
  return {
    id: 'agent-1',
    name: 'Skeptic',
    tension: 50,
    alignment: 0,
    trust: 50,
    mode: 'neutral',
    config: {
      name: 'Skeptic',
      aggressiveness: 0.7,
      patience: 0.6,
      influence_power: 0.8,
      style: 'analytical',
    },
    cooldowns: { autoAttackUntil: 0 },
    hasUsedAutoAttack: false,
    hasUsedLastStand: false,
    ...overrides,
  };
}

function makeUser(overrides: Partial<UserState> = {}): UserState {
  return {
    hr: 80,
    hrState: 'normal',
    lastInputAt: Date.now(),
    lastArgumentStrength: 'strong',
    ...overrides,
  };
}

function makeSession(overrides: Partial<SessionState> = {}): SessionState {
  return {
    turn: 5,
    activeAgent: 'agent-1',
    phase: 'user_turn',
    autoAttackCount: 0,
    userImmunityUntil: 0,
    ...overrides,
  };
}

function makeRelation(overrides: Partial<SocialRelation> = {}): SocialRelation {
  return {
    source: 'agent-1',
    target: 'agent-2',
    type: 'neutral',
    strength: 0,
    ...overrides,
  };
}

function makeEvent(overrides: Partial<RoomEventSnapshot> = {}): RoomEventSnapshot {
  return {
    type: 'agent_mention',
    agents: ['agent-1', 'agent-2'],
    turn: 5,
    ...overrides,
  };
}

function makeResponse(overrides: Partial<AgentMessageWithAwareness> = {}): AgentMessageWithAwareness {
  return {
    message: 'I disagree with this approach entirely.',
    emotion: 'neutral',
    targets: ['user'],
    argumentStrength: 'strong',
    raw: 'I disagree with this approach entirely.',
    intent: 'attack',
    ...overrides,
  };
}

// ══════════════════════════════════════════════════════════════
// ─── Social Graph Tests ─────────────────────────────────────
// ══════════════════════════════════════════════════════════════

describe('Social Graph', () => {

  // ── classifyRelation ──

  describe('classifyRelation', () => {
    it('should classify >40 as ally', () => {
      expect(classifyRelation(41)).toBe('ally');
      expect(classifyRelation(50)).toBe('ally');
      expect(classifyRelation(100)).toBe('ally');
    });

    it('should classify <-40 as opponent', () => {
      expect(classifyRelation(-41)).toBe('opponent');
      expect(classifyRelation(-50)).toBe('opponent');
      expect(classifyRelation(-100)).toBe('opponent');
    });

    it('should classify -40 to 40 as neutral', () => {
      expect(classifyRelation(-40)).toBe('neutral');
      expect(classifyRelation(0)).toBe('neutral');
      expect(classifyRelation(40)).toBe('neutral');
      expect(classifyRelation(20)).toBe('neutral');
      expect(classifyRelation(-20)).toBe('neutral');
    });

    it('should classify exact boundary values correctly', () => {
      // Exactly 40 → not > 40, not < -40 → neutral
      expect(classifyRelation(40)).toBe('neutral');
      // Exactly -40 → not > 40, not < -40 → neutral
      expect(classifyRelation(-40)).toBe('neutral');
    });
  });

  // ── getRelation ──

  describe('getRelation', () => {
    it('should find relation by source→target', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 30 })];
      expect(getRelation(graph, 'a', 'b')).toBeDefined();
      expect(getRelation(graph, 'a', 'b')!.strength).toBe(30);
    });

    it('should find relation bidirectionally (target→source)', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 30 })];
      expect(getRelation(graph, 'b', 'a')).toBeDefined();
      expect(getRelation(graph, 'b', 'a')!.strength).toBe(30);
    });

    it('should return undefined for non-existent relation', () => {
      const graph = [makeRelation({ source: 'a', target: 'b' })];
      expect(getRelation(graph, 'a', 'c')).toBeUndefined();
    });

    it('should return undefined for empty graph', () => {
      expect(getRelation([], 'a', 'b')).toBeUndefined();
    });

    it('should handle multiple relations and find the right one', () => {
      const graph = [
        makeRelation({ source: 'a', target: 'b', strength: 10 }),
        makeRelation({ source: 'b', target: 'c', strength: 50 }),
        makeRelation({ source: 'a', target: 'c', strength: -30 }),
      ];
      expect(getRelation(graph, 'b', 'c')!.strength).toBe(50);
      expect(getRelation(graph, 'a', 'c')!.strength).toBe(-30);
    });
  });

  // ── boostRelation ──

  describe('boostRelation', () => {
    it('should increase strength by amount', () => {
      const graph = [makeRelation({ strength: 0 })];
      const result = boostRelation(graph, 'agent-1', 'agent-2', 10);
      expect(result[0].strength).toBe(10);
    });

    it('should return a new array (no mutation)', () => {
      const graph = [makeRelation({ strength: 0 })];
      const result = boostRelation(graph, 'agent-1', 'agent-2', 10);
      expect(result).not.toBe(graph);
      expect(graph[0].strength).toBe(0); // original unchanged
    });

    it('should clamp strength to 100', () => {
      const graph = [makeRelation({ strength: 95 })];
      const result = boostRelation(graph, 'agent-1', 'agent-2', 20);
      expect(result[0].strength).toBe(100);
    });

    it('should reclassify type after boost', () => {
      const graph = [makeRelation({ strength: 35, type: 'neutral' })];
      const result = boostRelation(graph, 'agent-1', 'agent-2', 10);
      expect(result[0].strength).toBe(45);
      expect(result[0].type).toBe('ally');
    });

    it('should work bidirectionally', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const result = boostRelation(graph, 'b', 'a', 15);
      expect(result[0].strength).toBe(15);
    });

    it('should not affect unrelated relations', () => {
      const graph = [
        makeRelation({ source: 'a', target: 'b', strength: 0 }),
        makeRelation({ source: 'c', target: 'd', strength: 50 }),
      ];
      const result = boostRelation(graph, 'a', 'b', 10);
      expect(result[1].strength).toBe(50);
    });

    it('should handle exact clamp to 100', () => {
      const graph = [makeRelation({ strength: 100 })];
      const result = boostRelation(graph, 'agent-1', 'agent-2', 5);
      expect(result[0].strength).toBe(100);
    });
  });

  // ── damageRelation ──

  describe('damageRelation', () => {
    it('should decrease strength by amount', () => {
      const graph = [makeRelation({ strength: 0 })];
      const result = damageRelation(graph, 'agent-1', 'agent-2', -10);
      expect(result[0].strength).toBe(-10);
    });

    it('should return a new array (no mutation)', () => {
      const graph = [makeRelation({ strength: 0 })];
      const result = damageRelation(graph, 'agent-1', 'agent-2', -10);
      expect(result).not.toBe(graph);
      expect(graph[0].strength).toBe(0); // original unchanged
    });

    it('should clamp strength to -100', () => {
      const graph = [makeRelation({ strength: -95 })];
      const result = damageRelation(graph, 'agent-1', 'agent-2', -20);
      expect(result[0].strength).toBe(-100);
    });

    it('should reclassify type after damage', () => {
      const graph = [makeRelation({ strength: -35, type: 'neutral' })];
      const result = damageRelation(graph, 'agent-1', 'agent-2', -10);
      expect(result[0].strength).toBe(-45);
      expect(result[0].type).toBe('opponent');
    });

    it('should work bidirectionally', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const result = damageRelation(graph, 'b', 'a', -15);
      expect(result[0].strength).toBe(-15);
    });

    it('should not affect unrelated relations', () => {
      const graph = [
        makeRelation({ source: 'a', target: 'b', strength: 0 }),
        makeRelation({ source: 'c', target: 'd', strength: 50 }),
      ];
      const result = damageRelation(graph, 'a', 'b', -10);
      expect(result[1].strength).toBe(50);
    });
  });

  // ── createInitialRelations ──

  describe('createInitialRelations', () => {
    it('should create neutral relations for all agent pairs', () => {
      const agents = [
        makeAgent({ id: 'a', name: 'A' }),
        makeAgent({ id: 'b', name: 'B' }),
        makeAgent({ id: 'c', name: 'C' }),
      ];
      const relations = createInitialRelations(agents);

      // 3 agents → 3 pairs: a↔b, a↔c, b↔c
      const agentPairs = relations.filter(
        (r) => r.source !== 'user' && r.target !== 'user',
      );
      expect(agentPairs).toHaveLength(3);
      agentPairs.forEach((r) => {
        expect(r.type).toBe('neutral');
        expect(r.strength).toBe(0);
      });
    });

    it('should create agent→user relations for each agent', () => {
      const agents = [
        makeAgent({ id: 'a', name: 'A' }),
        makeAgent({ id: 'b', name: 'B' }),
        makeAgent({ id: 'c', name: 'C' }),
      ];
      const relations = createInitialRelations(agents);

      // 3 agents → 3 user relations
      const userRelations = relations.filter(
        (r) => r.source === 'user' || r.target === 'user',
      );
      expect(userRelations).toHaveLength(3);
      userRelations.forEach((r) => {
        expect(r.type).toBe('neutral');
        expect(r.strength).toBe(0);
        // source is the agent, target is 'user'
        expect(r.target).toBe('user');
      });
    });

    it('should return 6 total relations for 3 agents (3 pairs + 3 user)', () => {
      const agents = [
        makeAgent({ id: 'a', name: 'A' }),
        makeAgent({ id: 'b', name: 'B' }),
        makeAgent({ id: 'c', name: 'C' }),
      ];
      expect(createInitialRelations(agents)).toHaveLength(6);
    });

    it('should return 1 relation for 1 agent (0 pairs + 1 user)', () => {
      const agents = [makeAgent({ id: 'a', name: 'A' })];
      const relations = createInitialRelations(agents);
      expect(relations).toHaveLength(1);
      expect(relations[0].target).toBe('user');
    });

    it('should return empty array for no agents', () => {
      expect(createInitialRelations([])).toHaveLength(0);
    });

    it('should handle 2 agents (1 pair + 2 user = 3)', () => {
      const agents = [
        makeAgent({ id: 'a', name: 'A' }),
        makeAgent({ id: 'b', name: 'B' }),
      ];
      const relations = createInitialRelations(agents);
      expect(relations).toHaveLength(3);
    });
  });

  // ── updateSocialGraph ──

  describe('updateSocialGraph', () => {
    it('should handle agent_mention with attack description (-8)', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const event = makeEvent({
        type: 'agent_mention',
        agents: ['a', 'b'],
        description: 'Skeptic attacked CEO',
      });
      const result = updateSocialGraph(graph, event);
      expect(result[0].strength).toBe(-8);
    });

    it('should handle agent_mention with support description (+5)', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const event = makeEvent({
        type: 'agent_mention',
        agents: ['a', 'b'],
        description: 'Skeptic supported CEO',
      });
      const result = updateSocialGraph(graph, event);
      expect(result[0].strength).toBe(5);
    });

    it('should handle agent_mention with neutral/empty description (+2)', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const event = makeEvent({
        type: 'agent_mention',
        agents: ['a', 'b'],
        description: 'Skeptic mentioned CEO',
      });
      const result = updateSocialGraph(graph, event);
      expect(result[0].strength).toBe(2);
    });

    it('should handle agent_mention with no description (+2 default)', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const event = makeEvent({
        type: 'agent_mention',
        agents: ['a', 'b'],
      });
      const result = updateSocialGraph(graph, event);
      expect(result[0].strength).toBe(2);
    });

    it('should handle ally_forming with mutual +10 boost', () => {
      const graph = [
        makeRelation({ source: 'a', target: 'b', strength: 0 }),
        makeRelation({ source: 'b', target: 'c', strength: 0 }),
      ];
      const event = makeEvent({
        type: 'ally_forming',
        agents: ['a', 'b'],
      });
      const result = updateSocialGraph(graph, event);
      // a↔b relation gets +10 (bidirectional lookup, same entry)
      expect(result[0].strength).toBe(10);
      // b↔c should be unchanged
      expect(result[1].strength).toBe(0);
    });

    it('should handle coalition_signal damaging each agent→user by -5', () => {
      const graph = [
        makeRelation({ source: 'a', target: 'user', strength: 20 }),
        makeRelation({ source: 'b', target: 'user', strength: 10 }),
      ];
      const event = makeEvent({
        type: 'coalition_signal',
        agents: ['a', 'b'],
      });
      const result = updateSocialGraph(graph, event);
      expect(result[0].strength).toBe(15);
      expect(result[1].strength).toBe(5);
    });

    it('should handle clash_between_agents damaging relation by -10', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 30 })];
      const event = makeEvent({
        type: 'clash_between_agents',
        agents: ['a', 'b'],
      });
      const result = updateSocialGraph(graph, event);
      expect(result[0].strength).toBe(20);
    });

    it('should handle agent_reply with +3 boost', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const event = makeEvent({
        type: 'agent_reply',
        agents: ['a', 'b'],
      });
      const result = updateSocialGraph(graph, event);
      expect(result[0].strength).toBe(3);
    });

    it('should handle silent_agreement with mutual +4 boost', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const event = makeEvent({
        type: 'silent_agreement',
        agents: ['a', 'b'],
      });
      const result = updateSocialGraph(graph, event);
      // Bidirectional: same entry boosted twice → +8
      expect(result[0].strength).toBe(8);
    });

    it('should handle intervention with +3 boost to agent→user', () => {
      const graph = [makeRelation({ source: 'a', target: 'user', strength: 0 })];
      const event = makeEvent({
        type: 'intervention',
        agents: ['a'],
      });
      const result = updateSocialGraph(graph, event);
      expect(result[0].strength).toBe(3);
    });

    it('should not mutate the input graph', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const event = makeEvent({
        type: 'agent_mention',
        agents: ['a', 'b'],
        description: 'Skeptic supported CEO',
      });
      updateSocialGraph(graph, event);
      expect(graph[0].strength).toBe(0);
    });

    it('should return unchanged graph for unknown event type (no crash)', () => {
      const graph = [makeRelation({ source: 'a', target: 'b', strength: 0 })];
      const event = makeEvent({
        type: 'agent_mention',
        agents: [], // empty agents → no changes
      });
      const result = updateSocialGraph(graph, event);
      expect(result[0].strength).toBe(0);
    });
  });
});

// ══════════════════════════════════════════════════════════════
// ─── Room Context Tests ─────────────────────────────────────
// ══════════════════════════════════════════════════════════════

describe('Room Context', () => {

  // ── buildRoomContext ──

  describe('buildRoomContext', () => {
    const messages: MessageHistoryItem[] = [];

    it('should include user as first participant', () => {
      const agents = [makeAgent({ id: 'a', name: 'A' })];
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'topic', messages, [], []);

      expect(ctx.participants[0].role).toBe('user');
      expect(ctx.participants[0].id).toBe('user');
    });

    it('should include all agents as participants', () => {
      const agents = [
        makeAgent({ id: 'a', name: 'A', tension: 60 }),
        makeAgent({ id: 'b', name: 'B', tension: 40 }),
      ];
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'topic', messages, [], []);

      expect(ctx.participants).toHaveLength(3); // user + 2 agents
      expect(ctx.participants[1].name).toBe('A');
      expect(ctx.participants[2].name).toBe('B');
    });

    it('should map agent alignment to mode using classifyRelation', () => {
      const agents = [
        makeAgent({ id: 'a', name: 'A', alignment: 50 }),   // ally
        makeAgent({ id: 'b', name: 'B', alignment: -50 }),   // opponent
        makeAgent({ id: 'c', name: 'C', alignment: 0 }),     // neutral
      ];
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'topic', messages, [], []);

      expect(ctx.participants[1].mode).toBe('ally');
      expect(ctx.participants[2].mode).toBe('opponent');
      expect(ctx.participants[3].mode).toBe('neutral');
    });

    it('should set user mode from average agent→user relation', () => {
      const agents = [makeAgent({ id: 'a', name: 'A' })];
      const socialGraph = [
        makeRelation({ source: 'a', target: 'user', strength: 50 }), // ally
      ];
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'topic', messages, socialGraph, []);

      expect(ctx.participants[0].mode).toBe('ally');
    });

    it('should default user mode to neutral when no user relations exist', () => {
      const agents = [makeAgent({ id: 'a', name: 'A' })];
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'topic', messages, [], []);

      expect(ctx.participants[0].mode).toBe('neutral');
    });

    it('should use HR as user tension proxy', () => {
      const agents = [makeAgent({ id: 'a', name: 'A' })];
      const ctx = buildRoomContext(agents, makeUser({ hr: 95 }), makeSession(), 'topic', messages, [], []);

      expect(ctx.participants[0].tension).toBe(95);
    });

    it('should set agent isThinking to false', () => {
      const agents = [makeAgent({ id: 'a', name: 'A' })];
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'topic', messages, [], []);

      ctx.participants.forEach((p) => {
        expect(p.isThinking).toBe(false);
      });
    });

    it('should take only last 5 recent events', () => {
      const agents = [makeAgent({ id: 'a', name: 'A' })];
      const events = Array.from({ length: 10 }, (_, i) =>
        makeEvent({ turn: i }),
      );
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'topic', messages, [], events);

      expect(ctx.recentEvents).toHaveLength(5);
      expect(ctx.recentEvents[0].turn).toBe(5); // last 5: turns 5-9
    });

    it('should set activeTopic correctly', () => {
      const agents = [makeAgent({ id: 'a', name: 'A' })];
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'My Topic', messages, [], []);

      expect(ctx.activeTopic).toBe('My Topic');
    });

    it('should pass through socialGraph unchanged', () => {
      const agents = [makeAgent({ id: 'a', name: 'A' })];
      const graph = [makeRelation({ strength: 25 })];
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'topic', messages, graph, []);

      expect(ctx.socialGraph).toEqual(graph);
    });

    it('should compute user mode from average of all user relations', () => {
      const agents = [
        makeAgent({ id: 'a', name: 'A' }),
        makeAgent({ id: 'b', name: 'B' }),
      ];
      const socialGraph = [
        makeRelation({ source: 'a', target: 'user', strength: 60 }),  // ally
        makeRelation({ source: 'b', target: 'user', strength: -60 }), // opponent
      ];
      const ctx = buildRoomContext(agents, makeUser(), makeSession(), 'topic', messages, socialGraph, []);

      // average: (60 + -60) / 2 = 0 → neutral
      expect(ctx.participants[0].mode).toBe('neutral');
    });
  });

  // ── formatRoomContextForPrompt ──

  describe('formatRoomContextForPrompt', () => {
    it('should contain "ROOM CONTEXT:" header', () => {
      const ctx: RoomContext = {
        participants: [],
        socialGraph: [],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('ROOM CONTEXT:');
    });

    it('should contain "@name" mention instruction', () => {
      const ctx: RoomContext = {
        participants: [],
        socialGraph: [],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('@name');
    });

    it('should contain "[reply_to:" instruction', () => {
      const ctx: RoomContext = {
        participants: [],
        socialGraph: [],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('[reply_to:');
    });

    it('should format participant names with mode', () => {
      const ctx: RoomContext = {
        participants: [
          { id: 'user', name: 'User', role: 'user', mode: 'neutral', tension: 80, isThinking: false },
          { id: 'a', name: 'Skeptic', role: 'agent', mode: 'opponent', tension: 72, isThinking: false },
        ],
        socialGraph: [],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('Skeptic');
      expect(result).toContain('opponent');
    });

    it('should show tension fire emoji for agents', () => {
      const ctx: RoomContext = {
        participants: [
          { id: 'user', name: 'User', role: 'user', mode: 'neutral', tension: 80, isThinking: false },
          { id: 'a', name: 'Skeptic', role: 'agent', mode: 'opponent', tension: 72, isThinking: false },
        ],
        socialGraph: [],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('🔥72');
    });

    it('should show "No recent events" when no events', () => {
      const ctx: RoomContext = {
        participants: [],
        socialGraph: [],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('No recent events');
    });

    it('should show last event description', () => {
      const ctx: RoomContext = {
        participants: [],
        socialGraph: [],
        activeTopic: 'test',
        recentEvents: [
          makeEvent({ description: 'Skeptic attacked the user argument' }),
        ],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('Skeptic attacked the user argument');
    });

    it('should show agent↔agent social relations', () => {
      const ctx: RoomContext = {
        participants: [],
        socialGraph: [
          makeRelation({ source: 'a', target: 'b', type: 'opponent', strength: -50 }),
        ],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('a↔b');
      expect(result).toContain('opponent');
    });

    it('should show agent-to-user support/opposition', () => {
      const ctx: RoomContext = {
        participants: [],
        socialGraph: [
          makeRelation({ source: 'a', target: 'user', type: 'ally', strength: 60 }),
          makeRelation({ source: 'b', target: 'user', type: 'opponent', strength: -60 }),
        ],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('Supports User');
      expect(result).toContain('Opposes User');
      expect(result).toContain('a');
      expect(result).toContain('b');
    });

    it('should show "All relations neutral" for empty social graph', () => {
      const ctx: RoomContext = {
        participants: [],
        socialGraph: [],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('All relations neutral');
    });

    it('should not show neutral agent relations in social summary', () => {
      const ctx: RoomContext = {
        participants: [],
        socialGraph: [
          makeRelation({ source: 'a', target: 'b', type: 'neutral', strength: 0 }),
        ],
        activeTopic: 'test',
        recentEvents: [],
      };
      const result = formatRoomContextForPrompt(ctx);
      expect(result).toContain('All relations neutral');
    });
  });
});

// ══════════════════════════════════════════════════════════════
// ─── Concurrent Resolver Tests ──────────────────────────────
// ══════════════════════════════════════════════════════════════

describe('Concurrent Resolver', () => {

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ── selectConcurrentAgents ──

  describe('selectConcurrentAgents', () => {
    function makeMinimalContext(overrides: Partial<RoomContext> = {}): RoomContext {
      return {
        participants: [],
        socialGraph: [],
        activeTopic: 'test',
        recentEvents: [],
        ...overrides,
      };
    }

    it('should return only primary agent when selfDiscussionTurns >= maxSelfDiscussionTurns', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const others = [makeAgent({ id: 'b', name: 'B', tension: 80 })];
      const allAgents = [primary, ...others];
      const ctx = makeMinimalContext();
      const config = { ...DEFAULT_CONCURRENT_CONFIG, maxSelfDiscussionTurns: 2 };

      const result = selectConcurrentAgents(primary, allAgents, ctx, config, 2);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('a');
    });

    it('should return only primary agent when selfDiscussionTurns exceeds limit', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const others = [makeAgent({ id: 'b', name: 'B', tension: 90 })];
      const allAgents = [primary, ...others];
      const ctx = makeMinimalContext();

      const result = selectConcurrentAgents(primary, allAgents, ctx, DEFAULT_CONCURRENT_CONFIG, 5);
      expect(result).toHaveLength(1);
    });

    it('should always include primary agent first', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const others = [makeAgent({ id: 'b', name: 'B' })];
      const allAgents = [primary, ...others];
      const ctx = makeMinimalContext();

      const result = selectConcurrentAgents(primary, allAgents, ctx);
      expect(result[0].id).toBe('a');
    });

    it('should select mentioned agents with +50 score', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const mentioned = makeAgent({ id: 'b', name: 'CEO', tension: 10 });
      const allAgents = [primary, mentioned];
      const ctx = makeMinimalContext({
        recentEvents: [
          makeEvent({ description: 'Skeptic mentioned CEO in the argument' }),
        ],
      });

      const result = selectConcurrentAgents(primary, allAgents, ctx);
      expect(result).toHaveLength(2);
      expect(result[1].id).toBe('b');
    });

    it('should give high tension agents (>70) +30+ score', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const highTension = makeAgent({ id: 'b', name: 'B', tension: 85 });
      const allAgents = [primary, highTension];
      const ctx = makeMinimalContext();

      const result = selectConcurrentAgents(primary, allAgents, ctx);
      expect(result).toHaveLength(2);
      expect(result[1].id).toBe('b');
    });

    it('should penalize low tension allies (<30) by -20', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const lowTensionAlly = makeAgent({ id: 'b', name: 'B', tension: 20 });
      const allAgents = [primary, lowTensionAlly];
      const ctx = makeMinimalContext({
        socialGraph: [
          makeRelation({ source: 'b', target: 'a', type: 'ally', strength: 60 }),
        ],
      });

      const result = selectConcurrentAgents(primary, allAgents, ctx);
      // Score = -20 (low tension ally penalty), not > 0, so not selected
      expect(result).toHaveLength(1);
    });

    it('should give opponents +15 score', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const opponent = makeAgent({ id: 'b', name: 'B', tension: 50 });
      const allAgents = [primary, opponent];
      const ctx = makeMinimalContext({
        socialGraph: [
          makeRelation({ source: 'b', target: 'a', type: 'opponent', strength: -60 }),
        ],
      });

      const result = selectConcurrentAgents(primary, allAgents, ctx);
      expect(result).toHaveLength(2);
      expect(result[1].id).toBe('b');
    });

    it('should respect maxSimultaneous limit', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const others = [
        makeAgent({ id: 'b', name: 'B', tension: 80 }),
        makeAgent({ id: 'c', name: 'C', tension: 80 }),
        makeAgent({ id: 'd', name: 'D', tension: 80 }),
      ];
      const allAgents = [primary, ...others];
      const ctx = makeMinimalContext();
      const config = { ...DEFAULT_CONCURRENT_CONFIG, maxSimultaneous: 2 };

      const result = selectConcurrentAgents(primary, allAgents, ctx, config);
      expect(result.length).toBeLessThanOrEqual(2);
    });

    it('should exclude candidates with score <= 0', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const neutral = makeAgent({ id: 'b', name: 'B', tension: 50 }); // no mentions, no high tension, no opponent relation → score = 0
      const allAgents = [primary, neutral];
      const ctx = makeMinimalContext();

      const result = selectConcurrentAgents(primary, allAgents, ctx);
      // Score is 0 (not > 0), so only primary
      expect(result).toHaveLength(1);
    });

    it('should return only primary when no other agents exist', () => {
      const primary = makeAgent({ id: 'a', name: 'A' });
      const result = selectConcurrentAgents(primary, [primary], makeMinimalContext());
      expect(result).toHaveLength(1);
    });
  });

  // ── resolveCollisions ──

  describe('resolveCollisions', () => {
    it('should return responses unchanged and no clashes when disabled', () => {
      const responses = [
        makeResponse({ message: 'Hello world' }),
        makeResponse({ message: 'Hello world' }),
      ];
      const config: ConcurrentConfig = { ...DEFAULT_CONCURRENT_CONFIG, collisionResolution: false };

      const result = resolveCollisions(responses, config);
      expect(result.responses).toHaveLength(2);
      expect(result.clashes).toHaveLength(0);
      expect(result.responses[0].message).toBe('Hello world');
    });

    it('should return responses unchanged and no clashes for single response', () => {
      const responses = [makeResponse({ message: 'Hello world' })];

      const result = resolveCollisions(responses);
      expect(result.responses).toHaveLength(1);
      expect(result.clashes).toHaveLength(0);
    });

    it('should merge responses with >60% word overlap', () => {
      // Both messages share many significant words (>4 chars)
      const responses = [
        makeResponse({
          message: 'This approach is fundamentally flawed and will not succeed in practice',
          targets: [],
        }),
        makeResponse({
          message: 'This approach is fundamentally wrong and cannot succeed in reality',
          targets: [],
        }),
      ];

      const result = resolveCollisions(responses);
      // The second should be merged (prefixed with [Agreed])
      const merged = result.responses.find((r) => r.message.startsWith('[Agreed]'));
      expect(merged).toBeDefined();
    });

    it('should not merge responses with low word overlap', () => {
      const responses = [
        makeResponse({ message: 'The market analysis shows strong growth potential ahead', targets: [] }),
        makeResponse({ message: 'Engineering team needs more resources and time', targets: [] }),
      ];

      const result = resolveCollisions(responses);
      expect(result.responses).toHaveLength(2);
      const merged = result.responses.find((r) => r.message.startsWith('[Agreed]'));
      expect(merged).toBeUndefined();
    });

    it('should detect clashes with opposing intents on same target', () => {
      const responses = [
        makeResponse({
          intent: 'support',
          targets: ['user'],
          message: 'I think the user makes a good point about strategy',
        }),
        makeResponse({
          intent: 'attack',
          targets: ['user'],
          message: 'The user strategy is completely wrong and misguided',
        }),
      ];

      const result = resolveCollisions(responses);
      expect(result.clashes.length).toBeGreaterThanOrEqual(1);
      expect(result.clashes[0].topic).toBe('user');
    });

    it('should not detect clashes when intents are the same', () => {
      const responses = [
        makeResponse({
          intent: 'attack',
          targets: ['user'],
          message: 'The user argument is wrong because of reasons here',
        }),
        makeResponse({
          intent: 'attack',
          targets: ['user'],
          message: 'The user position is invalid for different reasons',
        }),
      ];

      const result = resolveCollisions(responses);
      expect(result.clashes).toHaveLength(0);
    });

    it('should not detect clashes when targets do not overlap', () => {
      const responses = [
        makeResponse({
          intent: 'support',
          targets: ['user'],
          message: 'I support the user argument here',
        }),
        makeResponse({
          intent: 'attack',
          targets: ['other'],
          message: 'I attack the other argument there',
        }),
      ];

      const result = resolveCollisions(responses);
      expect(result.clashes).toHaveLength(0);
    });

    it('should handle empty responses array', () => {
      const result = resolveCollisions([]);
      expect(result.responses).toHaveLength(0);
      expect(result.clashes).toHaveLength(0);
    });
  });

  // ── addMentionLinks ──

  describe('addMentionLinks', () => {
    it('should skip if response already has mentions', () => {
      const response = makeResponse({ mentions: ['CEO'] });
      const graph = [makeRelation({ source: 'a', target: 'b', type: 'ally', strength: 50 })];

      const result = addMentionLinks(response, graph);
      expect(result.mentions).toEqual(['CEO']);
      expect(result.message).not.toContain('@');
    });

    it('should skip when Math.random exceeds threshold', () => {
      jest.spyOn(Math, 'random').mockReturnValue(0.9); // > 0.6 threshold

      const response = makeResponse();
      const graph = [makeRelation({ source: 'a', target: 'b', type: 'ally', strength: 50 })];

      const result = addMentionLinks(response, graph);
      expect(result.mentions).toBeUndefined();
    });

    it('should add mention when Math.random is below threshold', () => {
      jest.spyOn(Math, 'random').mockReturnValue(0.3); // < 0.6 threshold

      const response = makeResponse({ message: 'Hello world' });
      const graph = [makeRelation({ source: 'a', target: 'b', type: 'ally', strength: 50 })];

      const result = addMentionLinks(response, graph);
      expect(result.mentions).toBeDefined();
      expect(result.mentions!.length).toBeGreaterThan(0);
      expect(result.message).toContain('@');
    });

    it('should not add mention when social graph has no non-neutral agent relations', () => {
      jest.spyOn(Math, 'random').mockReturnValue(0.3);

      const response = makeResponse({ message: 'Hello world' });
      const graph = [
        makeRelation({ source: 'a', target: 'b', type: 'neutral', strength: 0 }),
      ];

      const result = addMentionLinks(response, graph);
      expect(result.mentions).toBeUndefined();
    });

    it('should not add mention when all targets are on cooldown', () => {
      jest.spyOn(Math, 'random').mockReturnValue(0.3);

      const response = makeResponse({ message: 'Hello world' });
      const graph = [makeRelation({ source: 'a', target: 'b', type: 'ally', strength: 50 })];
      const cooldownMap = new Map<string, number>();
      // Put all possible cooldown keys on recent cooldown
      cooldownMap.set('unknown-a', Date.now());
      cooldownMap.set('unknown-b', Date.now());

      const result = addMentionLinks(response, graph, DEFAULT_CONCURRENT_CONFIG, cooldownMap);
      expect(result.mentions).toBeUndefined();
    });

    it('should prepend @target to message', () => {
      jest.spyOn(Math, 'random').mockReturnValue(0.3);

      const response = makeResponse({ message: 'I think this is right' });
      const graph = [makeRelation({ source: 'a', target: 'b', type: 'ally', strength: 50 })];

      const result = addMentionLinks(response, graph);
      expect(result.message).toContain('@');
      expect(result.message).toContain('I think this is right');
    });

    it('should skip when social graph is empty', () => {
      jest.spyOn(Math, 'random').mockReturnValue(0.3);

      const response = makeResponse({ message: 'Hello world' });
      const result = addMentionLinks(response, []);
      expect(result.mentions).toBeUndefined();
    });

    it('should respect custom mentionThreshold', () => {
      jest.spyOn(Math, 'random').mockReturnValue(0.3);

      const response = makeResponse({ message: 'Hello world' });
      const graph = [makeRelation({ source: 'a', target: 'b', type: 'ally', strength: 50 })];
      const config: ConcurrentConfig = { ...DEFAULT_CONCURRENT_CONFIG, mentionThreshold: 0.2 };

      // 0.3 > 0.2 → skip
      const result = addMentionLinks(response, graph, config);
      expect(result.mentions).toBeUndefined();
    });

    it('should filter out user relations from mention targets', () => {
      jest.spyOn(Math, 'random').mockReturnValue(0.3);

      const response = makeResponse({ message: 'Hello world' });
      const graph = [
        makeRelation({ source: 'a', target: 'user', type: 'ally', strength: 50 }),
      ];

      const result = addMentionLinks(response, graph);
      // user relations are filtered out, no targets → no mention
      expect(result.mentions).toBeUndefined();
    });
  });
});
