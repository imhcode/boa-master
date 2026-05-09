import { randomUUID } from 'crypto';
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Req,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../auth/public.decorator';
import { BrainstormService, StartBrainstormBody, BrainstormActionBody } from './brainstorm.service';
import type { BrainstormStreamEvent } from '../engine/brainstorm-engine';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { getAllTechniques, getAllCategories } from '../engine/technique-selector';

@Controller('brainstorm')
export class BrainstormController {
  constructor(
    private readonly brainstormService: BrainstormService,
    private readonly rateLimitService: RateLimitService,
  ) {}

  private resolveUserId(req: Request): string {
    if ((req.user as any)?.id) return (req.user as any).id;
    const deviceId = req.headers['x-device-id'] as string
      || (req.body as any)?.device_id
      || req.query?.device_id as string;
    if (deviceId) return deviceId;
    return randomUUID();
  }

  private resolveUserRole(req: Request): 'guest' | 'user' | 'premium' {
    return (req.user as any)?.role ?? 'guest';
  }

  /**
   * List available brainstorm techniques (BMAD).
   * GET /brainstorm/techniques
   */
  @Public()
  @Get('techniques')
  getTechniques() {
    return {
      techniques: getAllTechniques(),
      categories: getAllCategories(),
    };
  }

  /**
   * Start a new brainstorm session.
   * POST /brainstorm/start
   */
  @Post('start')
  async start(
    @Req() req: Request,
    @Body() body: StartBrainstormBody,
  ) {
    const userId = this.resolveUserId(req);
    const role = this.resolveUserRole(req);

    const limit = this.rateLimitService.checkBrainstormLimit(userId, role);
    if (!limit.allowed) {
      throw new HttpException(
        `Brainstorm limit reached. ${limit.remaining} remaining. Resets at ${limit.resetAt.toISOString()}`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const result = await this.brainstormService.startBrainstorm(userId, body);
    this.rateLimitService.recordBrainstorm(userId);
    return result;
  }

  /**
   * Get brainstorm history.
   * GET /brainstorm/history
   */
  @Public()
  @Get('history')
  async history(@Req() req: Request) {
    const userId = this.resolveUserId(req);
    return this.brainstormService.getHistory(userId);
  }

  /**
   * Get brainstorm session state.
   * GET /brainstorm/:id
   */
  @Public()
  @Get(':id')
  async getOne(@Param('id') id: string) {
    return this.brainstormService.getBrainstorm(id);
  }

  /**
   * Process brainstorm action (continue, reply, revise, end).
   * POST /brainstorm/:id/action
   */
  @Post(':id/action')
  async action(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body: BrainstormActionBody,
  ) {
    const userId = this.resolveUserId(req);
    // For non-streaming REST: collect all events and return final state
    const events: BrainstormStreamEvent[] = [];
    const generator = this.brainstormService.processAction(id, body);
    for await (const event of generator) {
      events.push(event);
    }
    // Return the last event (contains the result) plus the current state
    const state = await this.brainstormService.getBrainstorm(id);
    return {
      events,
      state,
    };
  }

  /**
   * Continue discussion after synthesis.
   * POST /brainstorm/:id/continue
   */
  @Public()
  @Post(':id/continue')
  async continue(@Param('id') id: string) {
    return this.brainstormService.continueDiscussion(id);
  }

  /**
   * Trigger synthesis.
   * POST /brainstorm/:id/synthesize
   */
  @Public()
  @Post(':id/synthesize')
  async synthesize(@Param('id') id: string) {
    const events: BrainstormStreamEvent[] = [];
    const generator = this.brainstormService.synthesize(id);
    for await (const event of generator) {
      events.push(event);
    }
    const state = await this.brainstormService.getBrainstorm(id);
    return { events, state };
  }

  /**
   * End brainstorm session.
   * POST /brainstorm/:id/end
   */
  @Public()
  @Post(':id/end')
  async end(@Param('id') id: string) {
    await this.brainstormService.endSession(id);
    return { status: 'ended' };
  }
}
