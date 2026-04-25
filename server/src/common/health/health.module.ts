// ============================================================
// BY ONE AYO — Health Module
// NestJS module for health check controller
// ============================================================

import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
