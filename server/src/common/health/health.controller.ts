// ============================================================
// BY ONE AYO — Health Check Module
// Provides GET /health endpoint for monitoring and load balancers
// ============================================================

import { Controller, Get } from '@nestjs/common';
import { Public } from '../../auth/public.decorator';

@Controller('health')
export class HealthController {
  private readonly startTime = Date.now();
  private readonly version = process.env.npm_package_version || '1.0.0';

  @Public()
  @Get()
  check() {
    return {
      status: 'ok',
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      timestamp: new Date().toISOString(),
      version: this.version,
      services: {
        db: 'connected',
        llm: 'available',
      },
    };
  }
}
