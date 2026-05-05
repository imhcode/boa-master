import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { Debate } from '../entities/debate.entity';
import { Score } from '../entities/score.entity';
import { Agent } from '../entities/agent.entity';
import { Turn } from '../entities/turn.entity';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Debate)
    private readonly debateRepo: Repository<Debate>,
    @InjectRepository(Score)
    private readonly scoreRepo: Repository<Score>,
    @InjectRepository(Agent)
    private readonly agentRepo: Repository<Agent>,
    @InjectRepository(Turn)
    private readonly turnRepo: Repository<Turn>,
  ) {}

  /**
   * Growth trends — daily/weekly/monthly with comparison to previous period.
   */
  async getGrowthTrends(days: number = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    const prevSince = new Date(since);
    prevSince.setDate(prevSince.getDate() - days);

    // Current period
    const currentUsers = await this.userRepo
      .createQueryBuilder('u')
      .where('u.created_at >= :since', { since })
      .getCount();

    const currentDebates = await this.debateRepo
      .createQueryBuilder('d')
      .where('d.started_at >= :since', { since })
      .getCount();

    // Previous period
    const prevUsers = await this.userRepo
      .createQueryBuilder('u')
      .where('u.created_at >= :prevSince AND u.created_at < :since', { prevSince, since })
      .getCount();

    const prevDebates = await this.debateRepo
      .createQueryBuilder('d')
      .where('d.started_at >= :prevSince AND d.started_at < :since', { prevSince, since })
      .getCount();

    const userGrowth = prevUsers === 0 ? 100 : Math.round(((currentUsers - prevUsers) / prevUsers) * 100);
    const debateGrowth = prevDebates === 0 ? 100 : Math.round(((currentDebates - prevDebates) / prevDebates) * 100);

    return {
      period: `${days}d`,
      users: { current: currentUsers, previous: prevUsers, growthPct: userGrowth },
      debates: { current: currentDebates, previous: prevDebates, growthPct: debateGrowth },
    };
  }

  /**
   * Funnel analysis — signup → first debate → repeat debate → premium.
   */
  async getFunnel() {
    const totalUsers = await this.userRepo.count();
    const usersWithDebate = await this.userRepo
      .createQueryBuilder('u')
      .innerJoin('debates', 'd', 'd.user_id = u.id')
      .select('COUNT(DISTINCT u.id)', 'count')
      .getRawOne();

    const usersWithRepeat = await this.userRepo
      .createQueryBuilder('u')
      .innerJoin('debates', 'd', 'd.user_id = u.id')
      .having('COUNT(d.id) >= 2')
      .select('COUNT(DISTINCT u.id)', 'count')
      .groupBy('u.id')
      .getRawMany();

    const premiumUsers = await this.userRepo.count({ where: { is_premium: true } as any });

    const firstDebate = parseInt(usersWithDebate?.count ?? '0', 10);
    const repeatDebate = usersWithRepeat.length;
    const total = totalUsers || 1;

    return {
      steps: [
        { name: 'Sign Up', count: totalUsers, pct: 100 },
        { name: 'First Debate', count: firstDebate, pct: Math.round((firstDebate / total) * 100) },
        { name: 'Repeat Debate', count: repeatDebate, pct: Math.round((repeatDebate / total) * 100) },
        { name: 'Premium', count: premiumUsers, pct: Math.round((premiumUsers / total) * 100) },
      ],
    };
  }

  /**
   * Score distribution — histogram buckets for total_score.
   */
  async getScoreDistribution() {
    const scores = await this.scoreRepo
      .createQueryBuilder('s')
      .select([
        'MIN(s.total_score) as min',
        'MAX(s.total_score) as max',
        'AVG(s.total_score)::numeric(10,2) as avg',
        'STDDEV(s.total_score)::numeric(10,2) as stddev',
      ])
      .getRawOne();

    // Histogram buckets: 0-20, 20-40, 40-60, 60-80, 80-100
    const buckets = await this.scoreRepo
      .createQueryBuilder('s')
      .select([
        `CASE
          WHEN s.total_score < 20 THEN '0-20'
          WHEN s.total_score < 40 THEN '20-40'
          WHEN s.total_score < 60 THEN '40-60'
          WHEN s.total_score < 80 THEN '60-80'
          ELSE '80-100'
        END as bucket`,
        'COUNT(*) as count',
      ])
      .groupBy('bucket')
      .orderBy('bucket')
      .getRawMany();

    return {
      stats: {
        min: parseFloat(scores?.min ?? '0'),
        max: parseFloat(scores?.max ?? '0'),
        avg: parseFloat(scores?.avg ?? '0'),
        stddev: parseFloat(scores?.stddev ?? '0'),
      },
      histogram: buckets.map((b) => ({
        range: b.bucket,
        count: parseInt(b.count, 10),
      })),
    };
  }

  /**
   * Time-series data for charting — debates per day over N days.
   */
  async getDebateTimeSeries(days: number = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const daily = await this.debateRepo
      .createQueryBuilder('d')
      .select([
        `DATE(d.started_at) as date`,
        'COUNT(*) as count',
      ])
      .where('d.started_at >= :since', { since })
      .groupBy('date')
      .orderBy('date')
      .getRawMany();

    const byStatus = await this.debateRepo
      .createQueryBuilder('d')
      .select([
        `DATE(d.started_at) as date`,
        'd.status as status',
        'COUNT(*) as count',
      ])
      .where('d.started_at >= :since', { since })
      .groupBy('date, d.status')
      .orderBy('date')
      .getRawMany();

    return {
      daily: daily.map((d) => ({ date: d.date, count: parseInt(d.count, 10) })),
      byStatus: byStatus.map((d) => ({ date: d.date, status: d.status, count: parseInt(d.count, 10) })),
      days,
    };
  }

  /**
   * User engagement segments — power users, casual, dormant.
   */
  async getUserSegments() {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Active users (debated in last 7 days)
    const activeCount = await this.userRepo
      .createQueryBuilder('u')
      .innerJoin('debates', 'd', 'd.user_id = u.id AND d.started_at >= :since', { since: sevenDaysAgo })
      .select('COUNT(DISTINCT u.id)', 'count')
      .getRawOne();

    // Power users (5+ debates in last 30 days)
    const powerCount = await this.userRepo
      .createQueryBuilder('u')
      .innerJoin('debates', 'd', 'd.user_id = u.id AND d.started_at >= :since', { since: thirtyDaysAgo })
      .having('COUNT(d.id) >= 5')
      .select('COUNT(DISTINCT u.id)', 'count')
      .groupBy('u.id')
      .getRawMany();

    const totalUsers = await this.userRepo.count();
    const active = parseInt(activeCount?.count ?? '0', 10);
    const power = powerCount.length;

    return {
      segments: [
        { name: 'Power Users', description: '5+ debates in 30d', count: power, pct: totalUsers ? Math.round((power / totalUsers) * 100) : 0 },
        { name: 'Active', description: '1+ debate in 7d', count: active, pct: totalUsers ? Math.round((active / totalUsers) * 100) : 0 },
        { name: 'Dormant', description: 'No debate in 7d', count: totalUsers - active, pct: totalUsers ? Math.round(((totalUsers - active) / totalUsers) * 100) : 0 },
      ],
    };
  }

  /**
   * AI Insights — auto-generated observations about the data.
   */
  async getAIInsights() {
    const insights: Array<{ category: string; insight: string; severity: 'info' | 'warning' | 'success' }> = [];

    // Check user growth
    const last7dUsers = await this.userRepo
      .createQueryBuilder('u')
      .where('u.created_at >= NOW() - INTERVAL \'7 days\'')
      .getCount();
    const prev7dUsers = await this.userRepo
      .createQueryBuilder('u')
      .where('u.created_at >= NOW() - INTERVAL \'14 days\' AND u.created_at < NOW() - INTERVAL \'7 days\'')
      .getCount();

    if (prev7dUsers > 0) {
      const growthPct = Math.round(((last7dUsers - prev7dUsers) / prev7dUsers) * 100);
      if (growthPct > 20) {
        insights.push({ category: 'Growth', insight: `User signups up ${growthPct}% week-over-week (${last7dUsers} vs ${prev7dUsers})`, severity: 'success' });
      } else if (growthPct < -20) {
        insights.push({ category: 'Growth', insight: `User signups down ${Math.abs(growthPct)}% week-over-week (${last7dUsers} vs ${prev7dUsers})`, severity: 'warning' });
      }
    }

    // Check debate activity
    const activeDebates = await this.debateRepo.count({ where: { status: 'active' } as any });
    if (activeDebates > 50) {
      insights.push({ category: 'Activity', insight: `${activeDebates} active debates — high activity`, severity: 'success' });
    } else if (activeDebates < 5) {
      insights.push({ category: 'Activity', insight: `Only ${activeDebates} active debates — low activity`, severity: 'warning' });
    }

    // Check completion rate
    const totalDebates = await this.debateRepo.count();
    const finishedDebates = await this.debateRepo.count({ where: { status: 'finished' } as any });
    const completionRate = totalDebates ? Math.round((finishedDebates / totalDebates) * 100) : 0;
    if (completionRate < 50 && totalDebates > 10) {
      insights.push({ category: 'Quality', insight: `Low debate completion rate: ${completionRate}% — users may be abandoning debates`, severity: 'warning' });
    }

    // Check score distribution
    const avgScore = await this.scoreRepo
      .createQueryBuilder('s')
      .select('AVG(s.total_score)::numeric(10,2)', 'avg')
      .getRawOne();
    const avg = parseFloat(avgScore?.avg ?? '0');
    if (avg > 0 && avg < 40) {
      insights.push({ category: 'Quality', insight: `Average score is low (${avg}) — AI opponents may be too strong`, severity: 'warning' });
    } else if (avg > 80) {
      insights.push({ category: 'Quality', insight: `Average score is high (${avg}) — AI opponents may be too easy`, severity: 'info' });
    }

    if (insights.length === 0) {
      insights.push({ category: 'System', insight: 'All metrics look healthy — no issues detected', severity: 'info' });
    }

    return { insights, generatedAt: new Date().toISOString() };
  }
}
