import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { User } from '../entities/user.entity';
import { Debate } from '../entities/debate.entity';
import { Score } from '../entities/score.entity';
import { Agent } from '../entities/agent.entity';

@Injectable()
export class StatsService {
  private readonly logger = new Logger('Stats');

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Debate)
    private readonly debateRepo: Repository<Debate>,
    @InjectRepository(Score)
    private readonly scoreRepo: Repository<Score>,
    @InjectRepository(Agent)
    private readonly agentRepo: Repository<Agent>,
  ) {}

  // ── 1.1 Dashboard Overview ──────────────────────────────────────

  async getDashboardOverview() {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalUsers,
      totalDebates,
      totalBrainstorms,
      activeDebates,
      newUsersToday,
      newUsersThisMonth,
      debatesToday,
      debatesThisMonth,
    ] = await Promise.all([
      this.userRepo.count(),
      this.debateRepo.count(),
      this.debateRepo.count({ where: { mode: 'brainstorm' } as any }),
      this.debateRepo.count({ where: { status: 'active' } as any }),
      this.userRepo.count({ where: { created_at: MoreThanOrEqual(todayStart) } as any }),
      this.userRepo.count({ where: { created_at: MoreThanOrEqual(monthStart) } as any }),
      this.debateRepo.count({ where: { started_at: MoreThanOrEqual(todayStart) } as any }),
      this.debateRepo.count({ where: { started_at: MoreThanOrEqual(monthStart) } as any }),
    ]);

    // DAU: users who had a debate today
    const dauResult = await this.debateRepo
      .createQueryBuilder('d')
      .select('COUNT(DISTINCT d.user_id)', 'dau')
      .where('d.started_at >= :today', { today: todayStart })
      .getRawOne();

    // MAU: users who had a debate this month
    const mauResult = await this.debateRepo
      .createQueryBuilder('d')
      .select('COUNT(DISTINCT d.user_id)', 'mau')
      .where('d.started_at >= :monthStart', { monthStart })
      .getRawOne();

    return {
      totalUsers,
      totalDebates,
      totalBrainstorms,
      activeDebates,
      newUsersToday,
      newUsersThisMonth,
      debatesToday,
      debatesThisMonth,
      dau: parseInt(dauResult?.dau ?? '0', 10),
      mau: parseInt(mauResult?.mau ?? '0', 10),
      timestamp: now.toISOString(),
    };
  }

  // ── 1.2 Mode Distribution ───────────────────────────────────────

  async getModeDistribution() {
    const result = await this.debateRepo
      .createQueryBuilder('d')
      .select('d.mode', 'mode')
      .addSelect('COUNT(*)', 'count')
      .groupBy('d.mode')
      .getRawMany();

    const distribution: Record<string, number> = {};
    for (const row of result) {
      distribution[row.mode] = parseInt(row.count, 10);
    }

    return { distribution, timestamp: new Date().toISOString() };
  }

  // ── 1.3 Completion Rate ─────────────────────────────────────────

  async getCompletionRate() {
    const result = await this.debateRepo
      .createQueryBuilder('d')
      .select('d.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('d.status')
      .getRawMany();

    const total = result.reduce((sum, r) => sum + parseInt(r.count, 10), 0);
    const byStatus: Record<string, { count: number; percentage: number }> = {};

    for (const row of result) {
      const count = parseInt(row.count, 10);
      byStatus[row.status] = {
        count,
        percentage: total > 0 ? Math.round((count / total) * 10000) / 100 : 0,
      };
    }

    const finished = byStatus['finished']?.count ?? 0;
    const completionRate = total > 0 ? Math.round((finished / total) * 10000) / 100 : 0;

    return { total, byStatus, completionRate, timestamp: new Date().toISOString() };
  }

  // ── 1.4 Score Distribution ──────────────────────────────────────

  async getScoreDistribution() {
    const stats = await this.scoreRepo
      .createQueryBuilder('s')
      .select([
        'AVG(s.total_score) as avg_score',
        'MIN(s.total_score) as min_score',
        'MAX(s.total_score) as max_score',
        'AVG(s.logic_score) as avg_logic',
        'AVG(s.defense_score) as avg_defense',
        'AVG(s.consistency_score) as avg_consistency',
        'AVG(s.xp_gained) as avg_xp',
      ])
      .getRawOne();

    // Percentiles
    const allScores = await this.scoreRepo
      .createQueryBuilder('s')
      .select('s.total_score')
      .orderBy('s.total_score', 'ASC')
      .getRawMany();

    const scores = allScores.map(s => parseInt(s.total_score, 10)).filter(Number.isFinite);
    const p50 = this.percentile(scores, 50);
    const p95 = this.percentile(scores, 95);

    return {
      avgScore: Math.round(parseFloat(stats?.avg_score ?? '0') * 100) / 100,
      minScore: parseInt(stats?.min_score ?? '0', 10),
      maxScore: parseInt(stats?.max_score ?? '0', 10),
      avgLogic: Math.round(parseFloat(stats?.avg_logic ?? '0') * 100) / 100,
      avgDefense: Math.round(parseFloat(stats?.avg_defense ?? '0') * 100) / 100,
      avgConsistency: Math.round(parseFloat(stats?.avg_consistency ?? '0') * 100) / 100,
      avgXp: Math.round(parseFloat(stats?.avg_xp ?? '0') * 100) / 100,
      p50,
      p95,
      totalScores: scores.length,
      timestamp: new Date().toISOString(),
    };
  }

  // ── 1.5 User Growth ─────────────────────────────────────────────

  async getUserGrowth(days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const daily = await this.userRepo
      .createQueryBuilder('u')
      .select("DATE(u.created_at)", 'date')
      .addSelect('COUNT(*)', 'count')
      .where('u.created_at >= :since', { since })
      .groupBy('date')
      .orderBy('date', 'ASC')
      .getRawMany();

    const weekly = await this.userRepo
      .createQueryBuilder('u')
      .select("DATE_TRUNC('week', u.created_at)", 'week')
      .addSelect('COUNT(*)', 'count')
      .where('u.created_at >= :since', { since })
      .groupBy('week')
      .orderBy('week', 'ASC')
      .getRawMany();

    // Guest → user conversion
    const conversion = await this.userRepo
      .createQueryBuilder('u')
      .select('u.auth_provider', 'provider')
      .addSelect('COUNT(*)', 'count')
      .groupBy('u.auth_provider')
      .getRawMany();

    return {
      daily: daily.map(d => ({ date: d.date, count: parseInt(d.count, 10) })),
      weekly: weekly.map(w => ({ week: w.week, count: parseInt(w.count, 10) })),
      conversionByProvider: conversion.map(c => ({ provider: c.provider, count: parseInt(c.count, 10) })),
      days,
      timestamp: new Date().toISOString(),
    };
  }

  // ── 1.6 Persona Popularity ──────────────────────────────────────

  async getPersonaPopularity() {
    // Most picked personas
    const pickRate = await this.agentRepo
      .createQueryBuilder('a')
      .select('a.persona_id', 'persona_id')
      .addSelect('a.name', 'name')
      .addSelect('COUNT(*)', 'pick_count')
      .groupBy('a.persona_id')
      .addGroupBy('a.name')
      .orderBy('pick_count', 'DESC')
      .limit(20)
      .getRawMany();

    // Win rate per persona (based on debates where persona was opponent and debate status=finished)
    const winRate = await this.agentRepo
      .createQueryBuilder('a')
      .leftJoin('a.debate', 'd')
      .select('a.persona_id', 'persona_id')
      .addSelect('a.name', 'name')
      .addSelect('a.role', 'role')
      .addSelect('COUNT(*)', 'total_debates')
      .addSelect("SUM(CASE WHEN d.status = 'finished' AND a.is_defeated = false THEN 1 ELSE 0 END)", 'wins')
      .groupBy('a.persona_id')
      .addGroupBy('a.name')
      .addGroupBy('a.role')
      .orderBy('total_debates', 'DESC')
      .limit(20)
      .getRawMany();

    return {
      pickRate: pickRate.map(p => ({
        personaId: p.persona_id,
        name: p.name,
        pickCount: parseInt(p.pick_count, 10),
      })),
      winRate: winRate.map(w => ({
        personaId: w.persona_id,
        name: w.name,
        role: w.role,
        totalDebates: parseInt(w.total_debates, 10),
        wins: parseInt(w.wins ?? '0', 10),
        winRate: parseInt(w.total_debates, 10) > 0
          ? Math.round((parseInt(w.wins ?? '0', 10) / parseInt(w.total_debates, 10)) * 10000) / 100
          : 0,
      })),
      timestamp: new Date().toISOString(),
    };
  }

  // ── 1.7 Engagement Metrics ──────────────────────────────────────

  async getEngagementMetrics() {
    // Average turns per debate
    const turnStats = await this.debateRepo
      .createQueryBuilder('d')
      .select('AVG(d.current_turn)', 'avg_turns')
      .addSelect('MIN(d.current_turn)', 'min_turns')
      .addSelect('MAX(d.current_turn)', 'max_turns')
      .where('d.status = :status', { status: 'finished' })
      .getRawOne();

    // Average session duration (finished debates)
    const durationStats = await this.debateRepo
      .createQueryBuilder('d')
      .select("AVG(EXTRACT(EPOCH FROM (d.finished_at - d.started_at)))", 'avg_duration_sec')
      .addSelect("MIN(EXTRACT(EPOCH FROM (d.finished_at - d.started_at)))", 'min_duration_sec')
      .addSelect("MAX(EXTRACT(EPOCH FROM (d.finished_at - d.started_at)))", 'max_duration_sec')
      .where('d.status = :status AND d.finished_at IS NOT NULL', { status: 'finished' })
      .getRawOne();

    // Debates per user
    const debatesPerUser = await this.debateRepo
      .createQueryBuilder('d')
      .select('AVG(sub.count)', 'avg_debates_per_user')
      .from((subQuery) =>
        subQuery
          .select('d2.user_id', 'user_id')
          .addSelect('COUNT(*)', 'count')
          .from(Debate, 'd2')
          .where('d2.user_id IS NOT NULL')
          .groupBy('d2.user_id'),
        'sub',
      )
      .getRawOne();

    // Messages per debate (turn count by type)
    const messageTypes = await this.debateRepo.manager
      .createQueryBuilder()
      .select('turn_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .from('turns', 't')
      .groupBy('turn_type')
      .getRawMany();

    return {
      avgTurnsPerDebate: Math.round(parseFloat(turnStats?.avg_turns ?? '0') * 100) / 100,
      minTurns: parseInt(turnStats?.min_turns ?? '0', 10),
      maxTurns: parseInt(turnStats?.max_turns ?? '0', 10),
      avgDurationSec: Math.round(parseFloat(durationStats?.avg_duration_sec ?? '0') * 100) / 100,
      minDurationSec: Math.round(parseFloat(durationStats?.min_duration_sec ?? '0') * 100) / 100,
      maxDurationSec: Math.round(parseFloat(durationStats?.max_duration_sec ?? '0') * 100) / 100,
      avgDebatesPerUser: Math.round(parseFloat(debatesPerUser?.avg_debates_per_user ?? '0') * 100) / 100,
      messageTypes: messageTypes.map(m => ({ type: m.type, count: parseInt(m.count, 10) })),
      timestamp: new Date().toISOString(),
    };
  }

  // ── 1.8 Retention ───────────────────────────────────────────────

  async getRetention(days = 30) {
    // Cohort analysis: users who registered N days ago, returned within each window
    const since = new Date();
    since.setDate(since.getDate() - days);

    // Get users who registered in the period
    const users = await this.userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.created_at'])
      .where('u.created_at >= :since', { since })
      .getMany();

    if (users.length === 0) {
      return { cohorts: [], totalUsers: 0, days, timestamp: new Date().toISOString() };
    }

    // For each cohort day, count how many had activity on D+1, D+7, D+30
    const userIds = users.map(u => u.id);
    const userDebates = await this.debateRepo
      .createQueryBuilder('d')
      .select(['d.user_id', 'd.started_at'])
      .where('d.user_id IN (:...userIds)', { userIds })
      .getMany();

    // Group users by registration date
    const cohortMap = new Map<string, { registered: number; d1: Set<string>; d7: Set<string>; d30: Set<string> }>();

    for (const user of users) {
      const regDate = user.created_at.toISOString().split('T')[0];
      if (!cohortMap.has(regDate)) {
        cohortMap.set(regDate, { registered: 0, d1: new Set(), d7: new Set(), d30: new Set() });
      }
      cohortMap.get(regDate)!.registered++;

      const regTime = user.created_at.getTime();
      const userActivities = userDebates.filter(d => d.user_id === user.id);

      for (const activity of userActivities) {
        if (!activity.started_at) continue;
        const diffDays = Math.floor((activity.started_at.getTime() - regTime) / 86400000);
        if (diffDays >= 1) cohortMap.get(regDate)!.d1.add(user.id);
        if (diffDays >= 7) cohortMap.get(regDate)!.d7.add(user.id);
        if (diffDays >= 30) cohortMap.get(regDate)!.d30.add(user.id);
      }
    }

    const cohorts = Array.from(cohortMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, data]) => ({
        date,
        registered: data.registered,
        d1: data.d1.size,
        d1Rate: data.registered > 0 ? Math.round((data.d1.size / data.registered) * 10000) / 100 : 0,
        d7: data.d7.size,
        d7Rate: data.registered > 0 ? Math.round((data.d7.size / data.registered) * 10000) / 100 : 0,
        d30: data.d30.size,
        d30Rate: data.registered > 0 ? Math.round((data.d30.size / data.registered) * 10000) / 100 : 0,
      }));

    return { cohorts, totalUsers: users.length, days, timestamp: new Date().toISOString() };
  }

  // ── Helper ──────────────────────────────────────────────────────

  private percentile(arr: number[], p: number): number {
    if (arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.ceil((p / 100) * sorted.length) - 1;
    return sorted[Math.max(0, idx)];
  }
}
