import { Controller, Get, UseGuards, Request } from '@nestjs/common';
import { RateLimitService } from './rate-limit.service';
import { JwtAuthGuard } from '../auth/auth.guard';
import type { RequestUser } from './rate-limit.guard';

@Controller('rate-limit')
@UseGuards(JwtAuthGuard)
export class RateLimitController {
  constructor(private readonly rateLimitService: RateLimitService) {}

  @Get('status')
  getStatus(@Request() req: { user: RequestUser }) {
    return this.rateLimitService.getSubscriptionInfo(
      req.user.id,
      req.user.role,
    );
  }

  @Get('tiers')
  getTiers() {
    return this.rateLimitService.getTierInfo();
  }
}
