import type {
  AgentState,
  UserState,
  SessionState,
  DebateScore,
  DebateResult,
  Turn,
  Debate,
} from '../types/debate.types';
import type { TurnContext, TurnResult } from './types';

// ─── Types ────────────────────────────────────────────────────────────

export type BonusType =
  | 'speed_bonus'
  | 'underdog_bonus'
  | 'boss_survive'
  | 'comeback'
  | 'perfect_win'
  | 'last_stand_counter';

export interface Bonus {
  type: BonusType;
  description: string;
  points: number;
}

export interface FullScore extends Omit<DebateScore, 'xp'> {
  total: number;
  bonus: number;
  xpEarned: number;
  grade: string;
  bonuses: Bonus[];
}

export interface LevelInfo {
  level: number;
  currentXP: number;
  nextLevelXP: number;
  progress: number; // 0-1
}

export interface TurnScore {
  logic: number;
  defense: number;
  consistency: number;
}

// ─── Per-Turn Scoring ────────────────────────────────────────────────

export function scoreTurn(
  argumentStrength: 'strong' | 'medium' | 'weak' | 'none',
  userAction: 'counter' | 'defend' | 'calm' | 'walk_out' | 'message' | undefined,
  isConsistent: boolean,
  partialConsistency: boolean,
): TurnScore {
  // Logic (0-40): based on agent's assessment of user argument
  let logic = 0;
  switch (argumentStrength) {
    case 'strong':
      logic = 35 + Math.floor(Math.random() * 6); // 35-40
      break;
    case 'medium':
      logic = 20 + Math.floor(Math.random() * 10); // 20-29
      break;
    case 'weak':
      logic = 10 + Math.floor(Math.random() * 10); // 10-19
      break;
    case 'none':
      logic = Math.floor(Math.random() * 5); // 0-4
      break;
  }

  // Defense (0-30): based on action taken
  let defense = 0;
  switch (userAction) {
    case 'counter':
      defense = 20 + Math.floor(Math.random() * 11); // 20-30
      break;
    case 'defend':
      defense = 10 + Math.floor(Math.random() * 6); // 10-15
      break;
    case 'calm':
      defense = 5 + Math.floor(Math.random() * 6); // 5-10
      break;
    case 'message':
      defense = Math.floor(Math.random() * 6); // 0-5
      break;
    case 'walk_out':
      defense = -10;
      break;
    default:
      defense = Math.floor(Math.random() * 3); // 0-2
  }

  // Consistency (0-30): based on argument coherence
  let consistency = 0;
  if (isConsistent) {
    consistency = 25 + Math.floor(Math.random() * 6); // 25-30
  } else if (partialConsistency) {
    consistency = 15 + Math.floor(Math.random() * 10); // 15-24
  } else {
    consistency = Math.floor(Math.random() * 11); // 0-10
  }

  return { logic, defense, consistency };
}

// ─── End-of-Debate Scoring ───────────────────────────────────────────

export function calculateFinalScore(
  debate: Debate,
  turnScores: TurnScore[],
  survivedAutoAttacks: number,
  counteredLastStand: boolean,
  wasLosing: boolean,
): FullScore {
  // Aggregate turn scores
  let logic = 0;
  let defense = 0;
  let consistency = 0;
  const turnCount = Math.max(turnScores.length, 1);

  for (const ts of turnScores) {
    logic += ts.logic;
    defense += ts.defense;
    consistency += ts.consistency;
  }

  // Normalize to 0-100 scale
  logic = Math.min(40, Math.max(0, Math.round(logic / turnCount)));
  defense = Math.min(30, Math.max(0, Math.round(defense / turnCount)));
  consistency = Math.min(30, Math.max(0, Math.round(consistency / turnCount)));

  const pressureHandling = Math.min(
    100,
    Math.round(
      ((100 - debate.user.hr + 70) / 70) * 100,
    ),
  );

  const baseTotal = logic + defense + consistency + pressureHandling;

  // Calculate bonuses
  const bonuses: Bonus[] = [];

  const allies = debate.agents.filter(a => a.mode === 'ally').length;
  const opponents = debate.agents.filter(a => a.mode === 'opponent').length;

  // Underdog bonus: won with majority opponents
  if (allies > 0 && opponents > allies && debate.status === 'ended') {
    bonuses.push({ type: 'underdog_bonus', description: 'Won against majority opponents', points: 10 });
  }

  // Boss survive: survived auto attack
  if (survivedAutoAttacks > 0) {
    bonuses.push({
      type: 'boss_survive',
      description: `Survived ${survivedAutoAttacks} Auto Attack${survivedAutoAttacks > 1 ? 's' : ''}`,
      points: 15 * survivedAutoAttacks,
    });
  }

  // Comeback: was losing but won
  if (wasLosing && allies >= opponents && debate.status === 'ended') {
    bonuses.push({ type: 'comeback', description: 'Comeback victory', points: 20 });
  }

  // Perfect win: all agents became allies
  if (allies === debate.agents.length && debate.agents.length > 1) {
    bonuses.push({ type: 'perfect_win', description: 'All agents converted to allies', points: 25 });
  }

  // Last stand counter
  if (counteredLastStand) {
    bonuses.push({ type: 'last_stand_counter', description: 'Countered Last Stand', points: 30 });
  }

  // Speed bonus: fast responses (check average turn time)
  const avgTurnTime = debate.turns.length > 0
    ? debate.turns.reduce((sum, _t, i) => sum + 10, 0) / debate.turns.length // placeholder
    : 30;
  if (avgTurnTime < 10) {
    bonuses.push({ type: 'speed_bonus', description: 'Quick thinker', points: 5 });
  }

  const bonusTotal = bonuses.reduce((sum, b) => sum + b.points, 0);
  const total = Math.min(100, baseTotal + bonusTotal);

  // XP: base * 10 + bonus * 5
  const xpEarned = Math.round(total * 10 + bonusTotal * 5);

  // Grade
  const grade = getGrade(total);

  return {
    logic,
    defense,
    consistency,
    pressureHandling,
    total,
    bonus: bonusTotal,
    xpEarned,
    grade,
    bonuses,
  };
}

function getGrade(total: number): string {
  if (total >= 90) return 'S';
  if (total >= 80) return 'A';
  if (total >= 70) return 'B';
  if (total >= 60) return 'C';
  if (total >= 50) return 'D';
  return 'F';
}

// ─── Debate Result ────────────────────────────────────────────────────

export function calculateDebateResult(
  debate: Debate,
  score: FullScore,
  agents: AgentState[],
): DebateResult {
  const allies = agents.filter(a => a.mode === 'ally').length;
  const opponents = agents.filter(a => a.mode === 'opponent').length;

  // Determine highlights (strongest turns)
  const highlights: Turn[] = [];
  for (const turn of debate.turns) {
    if (turn.strength === 'critical' || turn.clash) {
      highlights.push(turn);
    }
  }

  // Find strongest/weakest arguments
  const userTurns = debate.turns.filter(t => t.role === 'user');
  const strongestArgument = userTurns.find(t => t.strength === 'critical')?.message ?? null;
  const weakestArgument = userTurns.find(t => t.strength === 'low')?.message ?? null;

  // Emotional spike: find turn with highest tension context
  const emotionalSpike = debate.turns.find(t => t.strength === 'high' && t.type === 'attack')?.message ?? null;

  return {
    scores: {
      logic: score.logic,
      defense: score.defense,
      consistency: score.consistency,
      pressureHandling: score.pressureHandling,
      xp: score.xpEarned,
    },
    insights: {
      strongestArgument,
      weakestArgument,
      emotionalSpike,
    },
    highlights,
  };
}

// ─── Score Summary (for UI) ──────────────────────────────────────────

export function generateScoreSummary(
  score: FullScore,
  agents: AgentState[],
): string {
  const allies = agents.filter(a => a.mode === 'ally').length;
  const opponents = agents.filter(a => a.mode === 'opponent').length;
  const neutrals = agents.filter(a => a.mode === 'neutral').length;

  let summary = `📊 Final Score: ${score.total}/100 (Grade ${score.grade})\n\n`;
  summary += `🧠 Logic: ${score.logic}/40\n`;
  summary += `🛡️ Defense: ${score.defense}/30\n`;
  summary += `🔗 Consistency: ${score.consistency}/30\n`;
  summary += `💓 Pressure: ${score.pressureHandling}/100\n\n`;

  summary += `👥 Agents: ${allies} ally, ${opponents} opponent`;
  if (neutrals > 0) summary += `, ${neutrals} neutral`;
  summary += `\n\n`;

  summary += `⭐ XP Earned: ${score.xpEarned}\n`;

  if (score.bonuses.length > 0) {
    summary += `\n🎁 Bonuses:\n`;
    for (const b of score.bonuses) {
      summary += `  +${b.points} ${b.description}\n`;
    }
  }

  return summary;
}

// ─── XP & Level System ───────────────────────────────────────────────

export function calculateLevel(totalXP: number): LevelInfo {
  let level = 1;
  let xpNeeded = 100; // XP needed for level 2
  let accumulated = 0;

  while (accumulated + xpNeeded <= totalXP) {
    accumulated += xpNeeded;
    level++;
    xpNeeded = 100 * level * level; // quadratic scaling
  }

  const currentLevelXP = totalXP - accumulated;
  const nextLevelXP = xpNeeded;
  const progress = nextLevelXP > 0 ? currentLevelXP / nextLevelXP : 1;

  return {
    level,
    currentXP: currentLevelXP,
    nextLevelXP,
    progress: Math.min(1, Math.max(0, progress)),
  };
}

export function xpForLevel(level: number): number {
  // Total XP needed to reach `level` from 0
  let total = 0;
  for (let i = 1; i < level; i++) {
    total += 100 * i * i;
  }
  return total;
}
