import { randomUUID } from 'crypto';
import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Req,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../auth/public.decorator';
import { DebateService, StartDebateBody, QuickMatchBody, ActionBody } from './debate.service';

@Controller('debate')
export class DebateController {
  constructor(private readonly debateService: DebateService) {}

  /** Helper: extract userId from JWT, fall back to device_id or generate UUID */
  private resolveUserId(req: Request): string {
    // 1. Authenticated user from JWT
    if ((req.user as any)?.id) return (req.user as any).id;
    // 2. Guest with device_id (sent by mobile app for session continuity)
    const deviceId = req.headers['x-device-id'] as string
      || (req.body as any)?.device_id
      || req.query?.device_id as string;
    if (deviceId) return deviceId;
    // 3. Fallback — shouldn't happen if mobile sends device_id
    return randomUUID();
  }

  /**
   * Start a new debate session.
   * POST /debate/start
   */
  @Post('start')
  async start(
    @Req() req: Request,
    @Body() dto: StartDebateBody,
  ) {
    const userId = this.resolveUserId(req);
    return this.debateService.startDebate(userId, dto);
  }

  /**
   * Quick Match — random persona + optional/random topic, auto-start debate.
   * POST /debate/quickmatch
   */
  @Post('quickmatch')
  async quickMatch(
    @Req() req: Request,
    @Body() dto: QuickMatchBody,
  ) {
    const userId = this.resolveUserId(req);
    return this.debateService.quickMatch(userId, dto);
  }

  /**
   * List past debates for a user (paginated).
   * GET /debate/history?page=1&limit=20
   * NOTE: Must be defined before /:id to avoid route conflict.
   */
  @Public()
  @Get('history')
  async history(
    @Req() req: Request,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    const userId = this.resolveUserId(req);
    return this.debateService.getHistory(userId, page, limit);
  }

  /**
   * Get leaderboard of top scores.
   * GET /debate/leaderboard?limit=10
   * NOTE: Must be defined before /:id to avoid route conflict.
   */
  @Get('leaderboard')
  async leaderboard(
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ) {
    return this.debateService.getLeaderboard(limit);
  }

  /**
   * Get public history (for guest users without auth).
   * GET /debate/history/public?device_id=xxx&page=1&limit=20
   */
  @Public()
  @Get('history/public')
  async publicHistory(
    @Query('device_id') deviceId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    if (!deviceId) {
      return { debates: [], pagination: { page, limit, total: 0, totalPages: 0 } };
    }
    return this.debateService.getPublicHistory(deviceId, page, limit);
  }

  /**
   * Get user debate stats (XP, level, win rate, etc).
   * GET /debate/stats
   * NOTE: Must be defined before /:id to avoid route conflict.
   */
  @Public()
  @Get('stats')
  async stats(@Req() req: Request) {
    const userId = this.resolveUserId(req);
    const stats = await this.debateService.getStats(userId);
    if (!stats) {
      return {
        totalDebates: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        winRate: 0,
        avgScore: 0,
        bestScore: 0,
        totalXP: 0,
        level: 1,
        currentLevelXP: 0,
        nextLevelXP: 100,
        levelProgress: 0,
        recentGrades: [],
      };
    }
    return stats;
  }

  /**
   * Get debate state (for reconnect or polling).
   * GET /debate/:id
   */
  @Public()
  @Get(':id')
  async getOne(@Param('id') id: string) {
    return this.debateService.getDebate(id);
  }

  /**
   * Get debate result with scores (only for finished debates).
   * GET /debate/:id/result
   */
  @Public()
  @Get(':id/result')
  async getResult(@Param('id') id: string) {
    return this.debateService.getResult(id);
  }

  /**
   * User action: counter, defend, calm, or walk_out.
   * POST /debate/:id/action
   */
  @Post(':id/action')
  async action(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto: ActionBody,
  ) {
    const userId = this.resolveUserId(req);
    return this.debateService.processAction(id, userId, dto);
  }
}
