// ── Leaderboard Types ────────────────────────────────────────────

export type LeaderboardPeriod = 'weekly' | 'allTime';
export type LeaderboardCategory = 'score' | 'survive' | 'debates';

export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  totalScore: number;
  debatesCompleted: number;
  avgScore: number;
  longestSurvive: number;
  xp: number;
  level: number;
}

export interface LeaderboardResponse {
  period: LeaderboardPeriod;
  category: LeaderboardCategory;
  entries: LeaderboardEntry[];
  updatedAt: string;
}
