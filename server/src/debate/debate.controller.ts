import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Headers,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { DebateService, StartDebateBody, ActionBody } from './debate.service';

@Controller('debate')
export class DebateController {
  constructor(private readonly debateService: DebateService) {}

  /**
   * Start a new debate session.
   * POST /debate/start
   */
  @Post('start')
  async start(
    @Headers('x-user-id') userId: string,
    @Body() dto: StartDebateBody,
  ) {
    return this.debateService.startDebate(userId ?? 'guest', dto);
  }

  /**
   * List past debates for a user (paginated).
   * GET /debate/history?page=1&limit=20
   * NOTE: Must be defined before /:id to avoid route conflict.
   */
  @Get('history')
  async history(
    @Headers('x-user-id') userId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.debateService.getHistory(userId ?? 'guest', page, limit);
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
   * Get debate state (for reconnect or polling).
   * GET /debate/:id
   */
  @Get(':id')
  async getOne(@Param('id') id: string) {
    return this.debateService.getDebate(id);
  }

  /**
   * Get debate result with scores (only for finished debates).
   * GET /debate/:id/result
   */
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
    @Headers('x-user-id') userId: string,
    @Body() dto: ActionBody,
  ) {
    return this.debateService.processAction(id, userId ?? 'guest', dto);
  }
}
