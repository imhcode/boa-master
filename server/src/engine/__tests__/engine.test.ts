// ============================================================
// BY ONE AYO — Engine Unit Tests
// Pure function tests for tension, alignment, scoring,
// special-attacks, and influence systems
// ============================================================

import {
  updateTension,
  isInClashZone,
  getTensionDescription,
} from '../tension';
import {
  updateAlignment,
  getAlignmentDescription,
  hasSignificantShift,
  hasCrossedBoundary,
} from '../alignment';
import {
  scoreTurn,
  calculateFinalScore,
  calculateLevel,
  xpForLevel,
} from '../scoring';
import {
  canAutoAttack,
  canLastStand,
  triggerAutoAttack,
  autoAttackAftermath,
  telegraphAutoAttack,
  processLastStandOutcome,
} from '../special-attacks';
import {
  checkCoalition,
  getAllies,
  getOpponents,
  getNeutrals,
  getBalanceScore,
  getAgentRelationship,
  applyInfluenceToAll,
} from '../influence';
import {
  DEFAULT_ENGINE_CONFIG,
  TensionEventType,
  AlignmentEventType,
  clamp,
  classifyTension,
  classifyAlignment,
} from '../types';
import type { AgentState, UserState, SessionState, Debate, Turn } from '../../types/debate.types';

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

// ─── Tension Tests ────────────────────────────────────────────

describe('Tension System', () => {
  const config = DEFAULT_ENGINE_CONFIG;

  it('should increase tension on ATTACKED event', () => {
    const agent = makeAgent({ tension: 30 });
    const result = updateTension(agent, TensionEventType.ATTACKED, config);

    // baseImpact=15 * aggressiveness=0.7 = 10.5 → 30 + 10.5 - 3 = 37.5
    expect(result.tension).toBe(37.5);
  });

  it('should decrease tension on VALIDATED event', () => {
    const agent = makeAgent({ tension: 50 });
    const result = updateTension(agent, TensionEventType.VALIDATED, config);

    // baseImpact=-8 * 0.7 = -5.6 → 50 - 5.6 - 3 = 41.4
    expect(result.tension).toBe(41.4);
  });

  it('should clamp tension to 0-100 range', () => {
    const highAgent = makeAgent({ tension: 99, config: { ...makeAgent().config, aggressiveness: 1.0 } });
    const result = updateTension(highAgent, TensionEventType.AUTO_ATTACK, config);
    expect(result.tension).toBeLessThanOrEqual(100);

    const lowAgent = makeAgent({ tension: 1 });
    const lowResult = updateTension(lowAgent, TensionEventType.VALIDATED, config);
    expect(lowResult.tension).toBeGreaterThanOrEqual(0);
  });

  it('should classify tension states correctly', () => {
    expect(classifyTension(10, config.tensionThresholds)).toBe('calm');
    expect(classifyTension(50, config.tensionThresholds)).toBe('engaged');
    expect(classifyTension(80, config.tensionThresholds)).toBe('heated');
  });

  it('should apply decay per turn', () => {
    const agent = makeAgent({ tension: 50, config: { ...makeAgent().config, aggressiveness: 0 } });
    const result = updateTension(agent, TensionEventType.VALIDATED, config);
    // baseImpact=-8 * 0 = 0 (multiplier), but if disabled: just baseImpact
    // Actually: tensionMultiplierByAggressiveness=true, so delta = -8 * 0 = 0
    // tension = 50 + 0 - 3 = 47
    expect(result.tension).toBe(47);
  });

  it('should detect clash zone', () => {
    const heatedAgent = makeAgent({ tension: 75 });
    expect(isInClashZone(heatedAgent, config)).toBe(true);

    const engagedAgent = makeAgent({ tension: 50 });
    expect(isInClashZone(engagedAgent, config)).toBe(false);

    const calmAgent = makeAgent({ tension: 20 });
    expect(isInClashZone(calmAgent, config)).toBe(false);
  });

  it('should return correct tension descriptions', () => {
    expect(getTensionDescription(0)).toBe('Calm');
    expect(getTensionDescription(10)).toBe('Calm');
    expect(getTensionDescription(20)).toBe('Warming Up');
    expect(getTensionDescription(35)).toBe('Engaged');
    expect(getTensionDescription(55)).toBe('Tense');
    expect(getTensionDescription(75)).toBe('Heated');
    expect(getTensionDescription(90)).toBe('Intense');
    expect(getTensionDescription(98)).toBe('Critical');
  });
});

// ─── Alignment Tests ──────────────────────────────────────────

describe('Alignment System', () => {
  const config = DEFAULT_ENGINE_CONFIG;

  it('should increase alignment on STRONG_ARGUMENT event', () => {
    const agent = makeAgent({ alignment: 35, config: { ...makeAgent().config, influence_power: 1.0 } });
    const result = updateAlignment(agent, AlignmentEventType.STRONG_ARGUMENT, config);

    // baseDelta=10 * influence_power=1.0 = 10 → 35 + 10 = 45
    expect(result.alignment).toBe(45);
    expect(result.mode).toBe('ally'); // > 40 threshold
  });

  it('should decrease alignment on WEAK_ARGUMENT event', () => {
    const agent = makeAgent({ alignment: -30, config: { ...makeAgent().config, influence_power: 1.0 } });
    const result = updateAlignment(agent, AlignmentEventType.WEAK_ARGUMENT, config);

    // baseDelta=-12 * 1.0 = -12 → -30 - 12 = -42
    expect(result.alignment).toBe(-42);
    expect(result.mode).toBe('opponent'); // < -40 threshold
  });

  it('should clamp alignment to -100 to +100', () => {
    const agent = makeAgent({ alignment: 95, config: { ...makeAgent().config, influence_power: 2.0 } });
    const result = updateAlignment(agent, AlignmentEventType.STRONG_ARGUMENT, config);
    expect(result.alignment).toBe(100);

    const lowAgent = makeAgent({ alignment: -95, config: { ...makeAgent().config, influence_power: 2.0 } });
    const lowResult = updateAlignment(lowAgent, AlignmentEventType.WEAK_ARGUMENT, config);
    expect(lowResult.alignment).toBe(-100);
  });

  it('should detect significant alignment shifts', () => {
    expect(hasSignificantShift(0, 25)).toBe(true);   // shift >= 20
    expect(hasSignificantShift(0, 19)).toBe(false);   // shift < 20
    expect(hasSignificantShift(50, -30)).toBe(true);   // negative shift
  });

  it('should detect boundary crossings', () => {
    const result = hasCrossedBoundary(-30, -50, config);
    expect(result.crossed).toBe(true);
    expect(result.from).toBe('neutral');
    expect(result.to).toBe('opponent');

    const noCross = hasCrossedBoundary(10, 15, config);
    expect(noCross.crossed).toBe(false);
  });

  it('should return alignment descriptions', () => {
    expect(getAlignmentDescription(90)).toBe('Strong Ally');
    expect(getAlignmentDescription(50)).toBe('Sympathetic');
    expect(getAlignmentDescription(0)).toBe('Neutral');
    expect(getAlignmentDescription(-50)).toBe('Opponent');
    expect(getAlignmentDescription(-90)).toBe('Hostile');
  });
});

// ─── Scoring Tests ────────────────────────────────────────────

describe('Scoring System', () => {
  beforeEach(() => {
    // Make Math.random deterministic for consistent test results
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should score a strong argument with counter action', () => {
    const result = scoreTurn('strong', 'counter', true, false);

    // logic: 35 + floor(0.5 * 6) = 35 + 3 = 38
    // defense: 20 + floor(0.5 * 11) = 20 + 5 = 25
    // consistency: 25 + floor(0.5 * 6) = 25 + 3 = 28
    expect(result.logic).toBe(38);
    expect(result.defense).toBe(25);
    expect(result.consistency).toBe(28);
  });

  it('should penalize walk_out action', () => {
    const result = scoreTurn('strong', 'walk_out', true, false);
    expect(result.defense).toBe(-10);
  });

  it('should give low scores for weak arguments', () => {
    const result = scoreTurn('weak', 'message', false, false);

    // logic: 10 + floor(0.5 * 10) = 15
    // defense: floor(0.5 * 6) = 3
    // consistency: floor(0.5 * 11) = 5
    expect(result.logic).toBeLessThan(20);
    expect(result.defense).toBeLessThan(10);
  });

  it('should calculate level correctly from XP', () => {
    // Level 1: 0-100 XP (100 * 1 * 1 = 100)
    const level1 = calculateLevel(0);
    expect(level1.level).toBe(1);
    expect(level1.progress).toBe(0);

    // Level 2: 100-500 XP (100 * 2 * 2 = 400)
    const level2 = calculateLevel(100);
    expect(level2.level).toBe(2);
    expect(level2.progress).toBe(0);

    const level2Half = calculateLevel(300);
    expect(level2Half.level).toBe(2);
    expect(level2Half.progress).toBeCloseTo(0.5);
  });

  it('should calculate XP for level correctly', () => {
    expect(xpForLevel(1)).toBe(0);    // Start at 0
    expect(xpForLevel(2)).toBe(100);  // 100 * 1 * 1
    expect(xpForLevel(3)).toBe(500);  // 100 + 100 * 2 * 2 = 500
  });

  it('should calculate final score with bonuses', () => {
    const debate: Debate = {
      id: 'debate-1',
      idea: 'Test idea',
      mode: '1v1',
      agents: [makeAgent({ mode: 'ally' }), makeAgent({ id: 'agent-2', name: 'CEO', mode: 'opponent' })],
      user: makeUser({ hr: 75 }),
      session: makeSession({ phase: 'end' }),
      turns: [],
      status: 'ended',
      createdAt: new Date(),
    };

    const turnScores = [{ logic: 30, defense: 20, consistency: 25 }];
    const result = calculateFinalScore(debate, turnScores, 1, false, false);

    expect(result.bonuses.some((b) => b.type === 'boss_survive')).toBe(true);
    expect(result.total).toBeGreaterThan(0);
    expect(result.xpEarned).toBeGreaterThan(0);
  });
});

// ─── Special Attacks Tests ────────────────────────────────────

describe('Special Attacks', () => {
  it('should allow auto attack when all conditions are met', () => {
    const agent = makeAgent({
      tension: 96,
      trust: 20,
      hasUsedAutoAttack: false,
      cooldowns: { autoAttackUntil: 0 },
    });
    const user = makeUser({ lastArgumentStrength: 'weak' });
    const session = makeSession({ autoAttackCount: 0 });
    const now = Date.now();

    expect(canAutoAttack(agent, user, session, now)).toBe(true);
  });

  it('should block auto attack when tension too low', () => {
    const agent = makeAgent({
      tension: 80,
      trust: 20,
      hasUsedAutoAttack: false,
      cooldowns: { autoAttackUntil: 0 },
    });
    const user = makeUser({ lastArgumentStrength: 'weak' });
    const session = makeSession({ autoAttackCount: 0 });

    expect(canAutoAttack(agent, user, session, Date.now())).toBe(false);
  });

  it('should block auto attack when agent already used it', () => {
    const agent = makeAgent({
      tension: 96,
      trust: 20,
      hasUsedAutoAttack: true,
      cooldowns: { autoAttackUntil: 0 },
    });
    const user = makeUser({ lastArgumentStrength: 'weak' });
    const session = makeSession({ autoAttackCount: 0 });

    expect(canAutoAttack(agent, user, session, Date.now())).toBe(false);
  });

  it('should block auto attack when debate max reached', () => {
    const agent = makeAgent({
      tension: 96,
      trust: 20,
      hasUsedAutoAttack: false,
      cooldowns: { autoAttackUntil: 0 },
    });
    const user = makeUser({ lastArgumentStrength: 'weak' });
    const session = makeSession({ autoAttackCount: 2 });

    expect(canAutoAttack(agent, user, session, Date.now())).toBe(false);
  });

  it('should block auto attack when on cooldown', () => {
    const agent = makeAgent({
      tension: 96,
      trust: 20,
      hasUsedAutoAttack: false,
      cooldowns: { autoAttackUntil: Date.now() + 60000 },
    });
    const user = makeUser({ lastArgumentStrength: 'weak' });
    const session = makeSession({ autoAttackCount: 0 });

    expect(canAutoAttack(agent, user, session, Date.now())).toBe(false);
  });

  it('should trigger auto attack and set flags', () => {
    const agent = makeAgent({ tension: 96 });
    const session = makeSession();

    const result = triggerAutoAttack(agent, session);

    expect(result.updatedAgent.hasUsedAutoAttack).toBe(true);
    expect(result.updatedSession.autoAttackCount).toBe(1);
    expect(result.impact.strength).toBe('critical');
    expect(result.impact.effects).toContain('screen_shake');
  });

  it('should process auto attack aftermath', () => {
    const agent = makeAgent({ tension: 96 });
    const session = makeSession();

    const result = autoAttackAftermath(agent, session);

    expect(result.updatedAgent.tension).toBeGreaterThanOrEqual(70);
    expect(result.aftermath.effects).toContain('slow_unblur');
  });

  it('should generate telegraph with correct effects', () => {
    const agent = makeAgent();
    const telegraph = telegraphAutoAttack(agent);

    expect(telegraph.event).toBe('auto_attack_telegraph');
    expect(telegraph.duration).toBe(3000);
    expect(telegraph.countdown).toBe(true);
    expect(telegraph.effects).toContain('freeze_chat');
  });

  it('should block last stand for non-premium users', () => {
    const agents = [
      makeAgent({ id: 'opp', name: 'Opponent', mode: 'opponent', tension: 99, trust: 10, alignment: -95 }),
      makeAgent({ id: 'ally', name: 'Ally', mode: 'ally' }),
    ];
    const user = makeUser({ hr: 120, hrState: 'high' });
    const session = makeSession();

    expect(canLastStand(agents, user, session, Date.now())).toBe(false);
    expect(canLastStand(agents, user, session, Date.now(), DEFAULT_ENGINE_CONFIG, true)).toBe(true);
  });

  it('should process last stand outcomes correctly', () => {
    const agent = makeAgent({ alignment: -80 });
    const session = makeSession();

    // user_counters: alignment jumps +25
    const countered = processLastStandOutcome('user_counters', agent, session);
    expect(countered.updatedAgent.alignment).toBe(-55);

    // mutual_respect: alignment jumps +40
    const respected = processLastStandOutcome('mutual_respect', agent, session);
    expect(respected.updatedAgent.alignment).toBe(-40);
    expect(respected.updatedAgent.mode).toBe('neutral');

    // agent_walks_out
    const walked = processLastStandOutcome('agent_walks_out', agent, session);
    expect(walked.updatedAgent.alignment).toBe(-100);
  });
});

// ─── Influence & Coalition Tests ──────────────────────────────

describe('Influence & Coalition', () => {
  it('should get allies correctly', () => {
    const agents = [
      makeAgent({ id: 'a1', mode: 'ally' }),
      makeAgent({ id: 'a2', mode: 'neutral' }),
      makeAgent({ id: 'a3', mode: 'opponent' }),
    ];

    expect(getAllies(agents)).toHaveLength(1);
    expect(getOpponents(agents)).toHaveLength(1);
    expect(getNeutrals(agents)).toHaveLength(1);
  });

  it('should detect coalition when 2+ agents are opponents', () => {
    const agents = [
      makeAgent({ id: 'a1', name: 'A', alignment: -60, mode: 'opponent' }),
      makeAgent({ id: 'a2', name: 'B', alignment: -55, mode: 'opponent' }),
      makeAgent({ id: 'a3', name: 'C', alignment: 0, mode: 'neutral' }),
    ];

    const coalition = checkCoalition(agents, DEFAULT_ENGINE_CONFIG);
    expect(coalition).not.toBeNull();
    expect(coalition!.agents).toEqual(['A', 'B']);
  });

  it('should not form coalition with < 2 opponents below threshold', () => {
    const agents = [
      makeAgent({ id: 'a1', name: 'A', alignment: -60, mode: 'opponent' }),
      makeAgent({ id: 'a2', name: 'B', alignment: -40, mode: 'neutral' }),
    ];

    const coalition = checkCoalition(agents, DEFAULT_ENGINE_CONFIG);
    expect(coalition).toBeNull();
  });

  it('should calculate balance score correctly', () => {
    const agents = [
      makeAgent({ alignment: 50 }),
      makeAgent({ alignment: -30 }),
    ];

    // (50 + -30) / 2 = 10
    expect(getBalanceScore(agents)).toBe(10);
  });

  it('should return 0 balance for empty agents', () => {
    expect(getBalanceScore([])).toBe(0);
  });

  it('should classify agent relationships correctly', () => {
    const source = makeAgent();
    const ally = makeAgent({ alignment: 50 });
    const opponent = makeAgent({ alignment: -50 });
    const neutral = makeAgent({ alignment: 0 });

    expect(getAgentRelationship(source, ally)).toBe('ally');
    expect(getAgentRelationship(source, opponent)).toBe('opponent');
    expect(getAgentRelationship(source, neutral)).toBe('neutral');
  });

  it('should apply influence from ally to other agents', () => {
    const source = makeAgent({ id: 'src', mode: 'ally', config: { ...makeAgent().config, influence_power: 1.0 } });
    const target = makeAgent({ id: 'tgt', alignment: 0 });

    const result = applyInfluenceToAll(source, [target], DEFAULT_ENGINE_CONFIG);
    // ally delta = 1.0 * 8 = 8 → alignment = 0 + 8 = 8
    expect(result[0].alignment).toBe(8);
  });
});

// ─── Utility Tests ────────────────────────────────────────────

describe('Utility Functions', () => {
  it('should clamp values correctly', () => {
    expect(clamp(50, 0, 100)).toBe(50);
    expect(clamp(-10, 0, 100)).toBe(0);
    expect(clamp(150, 0, 100)).toBe(100);
  });

  it('should classify alignment correctly', () => {
    expect(classifyAlignment(50)).toBe('ally');
    expect(classifyAlignment(0)).toBe('neutral');
    expect(classifyAlignment(-50)).toBe('opponent');
  });
});
