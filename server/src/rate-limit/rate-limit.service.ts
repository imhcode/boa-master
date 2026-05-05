import { Injectable } from '@nestjs/common';
import type { UserRole } from '../auth/auth.service';

// ─── Types ──────────────────────────────────────────────────────────

interface DebateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

interface MessageLimitResult {
  allowed: boolean;
  remaining: number;
}

export interface SubscriptionInfo {
  tier: UserRole;
  debatesUsed: number;
  debatesMax: number;
  brainstormUsed: number;
  brainstormMax: number;
  messagesUsed: number;
  messagesMax: number;
  resetAt: Date;
}

// ─── Tier Config ────────────────────────────────────────────────────

const DEBATE_LIMITS: Record<UserRole, number> = {
  guest: 3,
  user: 5,
  premium: Infinity,
  admin: Infinity,
};

const BRAINSTORM_LIMITS: Record<UserRole, number> = {
  guest: 2,
  user: 3,
  premium: Infinity,
  admin: Infinity,
};

const MESSAGE_LIMITS: Record<UserRole, number> = {
  guest: 100,
  user: 100,
  premium: Infinity,
  admin: Infinity,
};

// ─── Service ────────────────────────────────────────────────────────

@Injectable()
export class RateLimitService {
  private debateCounters = new Map<string, number>();
  private brainstormCounters = new Map<string, number>();
  private messageCounters = new Map<string, number>();

  // ── Debate Limits ─────────────────────────────────────────────────

  checkDebateLimit(userId: string, role: UserRole): DebateLimitResult {
    // Admin bypasses all rate limits
    if (role === 'admin') {
      return { allowed: true, remaining: Infinity, resetAt: this.getDailyKey(userId).resetAt };
    }
    const max = DEBATE_LIMITS[role];
    const { key, resetAt } = this.getDailyKey(userId);

    const used = this.debateCounters.get(key) ?? 0;
    const remaining = Math.max(0, max - used);

    return {
      allowed: used < max,
      remaining,
      resetAt,
    };
  }

  recordDebate(userId: string): void {
    const { key } = this.getDailyKey(userId);
    const current = this.debateCounters.get(key) ?? 0;
    this.debateCounters.set(key, current + 1);
  }

  // ── Brainstorm Limits ──────────────────────────────────────────────

  checkBrainstormLimit(userId: string, role: UserRole): DebateLimitResult {
    // Admin bypasses all rate limits
    if (role === 'admin') {
      return { allowed: true, remaining: Infinity, resetAt: this.getDailyKey(userId).resetAt };
    }
    const max = BRAINSTORM_LIMITS[role];
    const { key, resetAt } = this.getDailyKey(userId);

    const used = this.brainstormCounters.get(key) ?? 0;
    const remaining = Math.max(0, max - used);

    return {
      allowed: used < max,
      remaining,
      resetAt,
    };
  }

  recordBrainstorm(userId: string): void {
    const { key } = this.getDailyKey(userId);
    const current = this.brainstormCounters.get(key) ?? 0;
    this.brainstormCounters.set(key, current + 1);
  }

  // ── Message Limits ────────────────────────────────────────────────

  checkMessageLimit(userId: string, role: UserRole): MessageLimitResult {
    // Admin bypasses all rate limits
    if (role === 'admin') {
      return { allowed: true, remaining: Infinity };
    }
    const max = MESSAGE_LIMITS[role];
    const used = this.messageCounters.get(userId) ?? 0;
    const remaining = Math.max(0, max - used);

    return {
      allowed: used < max,
      remaining,
    };
  }

  recordMessage(userId: string): void {
    const current = this.messageCounters.get(userId) ?? 0;
    this.messageCounters.set(userId, current + 1);
  }

  resetMessageCounter(userId: string): void {
    this.messageCounters.delete(userId);
  }

  // ── Subscription Info ─────────────────────────────────────────────

  getSubscriptionInfo(userId: string, role: UserRole): SubscriptionInfo {
    const debateLimit = this.checkDebateLimit(userId, role);
    const brainstormLimit = this.checkBrainstormLimit(userId, role);
    const messageUsed = this.messageCounters.get(userId) ?? 0;
    const messageMax = MESSAGE_LIMITS[role];

    return {
      tier: role,
      debatesUsed: this.debateCounters.get(this.getDailyKey(userId).key) ?? 0,
      debatesMax: DEBATE_LIMITS[role],
      brainstormUsed: this.brainstormCounters.get(this.getDailyKey(userId).key) ?? 0,
      brainstormMax: BRAINSTORM_LIMITS[role],
      messagesUsed: messageUsed,
      messagesMax: messageMax,
      resetAt: debateLimit.resetAt,
    };
  }

  // ── Tier Info (static) ────────────────────────────────────────────

  getTierInfo() {
    return [
      {
        tier: 'guest' as UserRole,
        debatesPerDay: 3,
        brainstormPerDay: 2,
        messagesPerDebate: 100,
        features: ['Basic personas', '1v1 debate', 'Score tracking'],
      },
      {
        tier: 'user' as UserRole,
        debatesPerDay: 5,
        brainstormPerDay: 3,
        messagesPerDebate: 100,
        features: ['All personas', 'Multi-agent debate', 'History & replay', 'Leaderboard'],
      },
      {
        tier: 'premium' as UserRole,
        debatesPerDay: Infinity,
        brainstormPerDay: Infinity,
        messagesPerDebate: Infinity,
        features: [
          'Everything in User',
          'Unlimited debates',
          'Unlimited brainstorms',
          'Unlimited messages',
          'Last Stand events',
          'Video export',
        ],
      },
    ];
  }

  // ── Private Helpers ───────────────────────────────────────────────

  private getDailyKey(userId: string) {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10); // YYYY-MM-DD
    const resetAt = new Date(now);
    resetAt.setHours(24, 0, 0, 0);

    return {
      key: `${userId}_${dateStr}`,
      resetAt,
    };
  }
}
