import {
  Controller,
  Get,
  Query,
  DefaultValuePipe,
  ParseIntPipe,
  HttpException,
  HttpStatus,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { LeaderboardService } from './leaderboard.service';
import { Public } from '../auth/public.decorator';
import type {
  LeaderboardPeriod,
  LeaderboardCategory,
} from './leaderboard.types';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboardService: LeaderboardService) {}

  /**
   * Get global leaderboard rankings.
   * GET /leaderboard?period=weekly&category=score&limit=20
   * Public endpoint — no auth required. Rate-limited per IP.
   */
  @Public()
  @Get()
  async getLeaderboard(
    @Req() req: Request,
    @Query('period', new DefaultValuePipe('weekly')) period: LeaderboardPeriod,
    @Query('category', new DefaultValuePipe('score')) category: LeaderboardCategory,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    // Per-IP throttle
    const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    if (!this.leaderboardService.checkThrottle(ip)) {
      throw new HttpException(
        { statusCode: 429, message: 'Too many requests. Try again in a minute.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Validate period
    const validPeriods: LeaderboardPeriod[] = ['weekly', 'allTime'];
    const safePeriod = validPeriods.includes(period) ? period : 'weekly';

    // Validate category
    const validCategories: LeaderboardCategory[] = ['score', 'survive', 'debates'];
    const safeCategory = validCategories.includes(category) ? category : 'score';

    return this.leaderboardService.getLeaderboard(safePeriod, safeCategory, limit);
  }
}
