import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { Score } from '../entities/score.entity';
import {
  LeaderboardPeriod,
  LeaderboardCategory,
  LeaderboardEntry,
  LeaderboardResponse,
} from './leaderboard.types';

@Injectable()
export class LeaderboardService {
  private readonly logger = new Logger('Leaderboard');

  // ── Simple per-IP throttle (prevent scraping) ──────────────────
  private readonly ipCalls = new Map<string, { count: number; resetAt: number }>();
  private static readonly THROTTLE_LIMIT = 30; // 30 requests
  private static readonly THROTTLE_WINDOW_MS = 60_000; // per minute

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Score)
    private readonly scoreRepo: Repository<Score>,
  ) {}

  /** Check and enforce per-IP throttle. Returns true if allowed. */
  checkThrottle(ip: string): boolean {
    const now = Date.now();
    const entry = this.ipCalls.get(ip);

    if (!entry || now > entry.resetAt) {
      this.ipCalls.set(ip, { count: 1, resetAt: now + LeaderboardService.THROTTLE_WINDOW_MS });
      return true;
    }

    entry.count++;
    return entry.count <= LeaderboardService.THROTTLE_LIMIT;
  }

  // ── Public API ────────────────────────────────────────────────

  async getLeaderboard(
    period: LeaderboardPeriod = 'weekly',
    category: LeaderboardCategory = 'score',
    limit = 20,
  ): Promise<LeaderboardResponse> {
    const maxLimit = Math.min(limit, 50);
    const since = period === 'weekly' ? this.getWeekStart() : undefined;

    // Aggregate scores grouped by user
    const rows = await this.aggregateScores(since, maxLimit, category);

    // Enrich with user data — hide user IDs, use display_name or 'Anonymous'
    const entries: LeaderboardEntry[] = rows.map((row, index) => ({
      rank: index + 1,
      displayName: this.sanitizeDisplayName(row.display_name),
      totalScore: Number(row.total_score) || 0,
      debatesCompleted: Number(row.debate_count) || 0,
      avgScore: Number(row.avg_score) || 0,
      longestSurvive: Number(row.longest_survive) || 0,
      xp: Number(row.xp) || 0,
      level: Number(row.level) || 1,
    }));

    return {
      period,
      category,
      entries,
      updatedAt: new Date().toISOString(),
    };
  }

  // ── Aggregation Query ─────────────────────────────────────────

  private async aggregateScores(
    since: Date | undefined,
    limit: number,
    category: LeaderboardCategory,
  ): Promise<AggRow[]> {
    const params: (Date | number)[] = [];
    let dateFilter = '';
    let paramIdx = 1;
    if (since) {
      dateFilter = `AND s.created_at >= $${paramIdx}`;
      params.push(since);
      paramIdx++;
    }
    params.push(limit);
    const limitParam = `$${paramIdx}`;

    const orderBy = this.getOrderByClause(category);

    const raw = await this.scoreRepo.query(
      `SELECT
        s.user_id,
        u.display_name,
        u.xp,
        u.level,
        u.debates_completed,
        SUM(s.total_score) AS total_score,
        COUNT(s.id) AS debate_count,
        ROUND(AVG(s.total_score)) AS avg_score,
        MAX(s.consistency_score) AS longest_survive
      FROM scores s
      JOIN users u ON u.id::text = s.user_id::text
      WHERE s.user_id IS NOT NULL ${dateFilter}
      GROUP BY s.user_id, u.display_name, u.xp, u.level, u.debates_completed
      ${orderBy}
      LIMIT ${limitParam}`,
      params,
    );

    return raw as AggRow[];
  }

  // ── Sort by category ──────────────────────────────────────────

  private getOrderByClause(category: LeaderboardCategory): string {
    switch (category) {
      case 'score':
        return 'ORDER BY total_score DESC';
      case 'survive':
        return 'ORDER BY longest_survive DESC, total_score DESC';
      case 'debates':
        return 'ORDER BY debate_count DESC, total_score DESC';
      default:
        return 'ORDER BY total_score DESC';
    }
  }

  // ── Sanitization ──────────────────────────────────────────────

  /** Strip potential XSS from display names, truncate to 30 chars */
  private sanitizeDisplayName(name: string | null | undefined): string {
    if (!name) return 'Anonymous';
    // Remove HTML/script tags
    const clean = name
      .replace(/<[^>]*>/g, '')
      .replace(/[<>"'&]/g, '')
      .trim();
    return clean.slice(0, 30) || 'Anonymous';
  }

  // ── Helpers ───────────────────────────────────────────────────

  private getWeekStart(): Date {
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1); // Monday
    const monday = new Date(now.setDate(diff));
    monday.setHours(0, 0, 0, 0);
    return monday;
  }
}

// ── Raw query row shape ────────────────────────────────────────
interface AggRow {
  user_id: string;
  display_name: string;
  xp: string;
  level: string;
  debates_completed: string;
  total_score: string;
  debate_count: string;
  avg_score: string;
  longest_survive: string;
}
