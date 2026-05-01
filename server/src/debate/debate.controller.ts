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
import { DebateService, StartDebateBody, ActionBody } from './debate.service';

@Controller('debate')
export class DebateController {
  constructor(private readonly debateService: DebateService) {}

  /** Helper: extract userId from request, generate UUID for unauthenticated guests */
  private resolveUserId(req: Request): string {
    return (req.user as any)?.id ?? randomUUID();
  }

  /**
   * Start a new debate session.
   * POST /debate/start
   */
  @Public()
  @Post('start')
  async start(
    @Req() req: Request,
    @Body() dto: StartDebateBody,
  ) {
    const userId = this.resolveUserId(req);
    return this.debateService.startDebate(userId, dto);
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
  @Public()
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
