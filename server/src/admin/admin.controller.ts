import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AdminGuard } from './admin.guard';
import { AdminOnly } from './admin-only.decorator';
import { AdminService } from './admin.service';
import { AuditLogService } from './audit-log.service';
import { StatsService } from './stats.service';
import type { AuditAction, AuditTargetType } from './audit-log.entity';

// ── DTOs ──

class AdminLoginDto {
  email!: string;
  password!: string;
}

// ── Controller ──

@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly auditLog: AuditLogService,
    private readonly statsService: StatsService,
  ) {}

  // ── Auth ──

  @Post('login')
  async login(@Body() dto: AdminLoginDto) {
    return this.adminService.loginAdmin(dto.email, dto.password);
  }

  // ── Dashboard ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('dashboard')
  async dashboard() {
    return this.statsService.getDashboardOverview();
  }

  // ── Stats ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/modes')
  async modeDistribution() {
    return this.statsService.getModeDistribution();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/completion')
  async completionRate() {
    return this.statsService.getCompletionRate();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/scores')
  async scoreDistribution() {
    return this.statsService.getScoreDistribution();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/growth')
  async userGrowth(@Query('days') days?: string) {
    return this.statsService.getUserGrowth(days ? parseInt(days, 10) : undefined);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/personas')
  async personaPopularity() {
    return this.statsService.getPersonaPopularity();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/engagement')
  async engagementMetrics() {
    return this.statsService.getEngagementMetrics();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/retention')
  async retention(@Query('days') days?: string) {
    return this.statsService.getRetention(days ? parseInt(days, 10) : undefined);
  }

  // ── Audit Logs ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('audit-logs')
  async getAuditLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('action') action?: AuditAction,
    @Query('targetType') targetType?: AuditTargetType,
    @Query('targetId') targetId?: string,
  ) {
    return this.auditLog.getLogs({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      action,
      targetType,
      targetId,
    });
  }
}
