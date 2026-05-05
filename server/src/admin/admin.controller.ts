import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  Res,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AdminGuard } from './admin.guard';
import { AdminOnly } from './admin-only.decorator';
import { AdminService } from './admin.service';
import { AuditLogService } from './audit-log.service';
import { StatsService } from './stats.service';
import { UserService } from './user.service';
import { DebateAdminService } from './debate-admin.service';
import { ConfigService } from './config.service';
import { NotificationService } from './notification.service';
import { AnalyticsService } from './analytics.service';
import type { AuditAction, AuditTargetType } from './audit-log.entity';
import type { ReportReason, ReportStatus } from './report.entity';

class AdminLoginDto {
  email!: string;
  password!: string;
}

class BanDto {
  banned!: boolean;
}

class RoleDto {
  role!: string;
}

class ConfigDto {
  key!: string;
  value!: Record<string, unknown>;
  description?: string;
}

class FeatureFlagDto {
  key!: string;
  enabled!: boolean;
}

class ReportReviewDto {
  status!: ReportStatus;
  adminNotes?: string;
}

@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly auditLog: AuditLogService,
    private readonly statsService: StatsService,
    private readonly userService: UserService,
    private readonly debateAdminService: DebateAdminService,
    private readonly configService: ConfigService,
    private readonly notificationService: NotificationService,
    private readonly analyticsService: AnalyticsService,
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
  async modeDistribution() { return this.statsService.getModeDistribution(); }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/completion')
  async completionRate() { return this.statsService.getCompletionRate(); }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/scores')
  async scoreDistribution() { return this.statsService.getScoreDistribution(); }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/growth')
  async userGrowth(@Query('days') days?: string) {
    return this.statsService.getUserGrowth(days ? parseInt(days, 10) : undefined);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/personas')
  async personaPopularity() { return this.statsService.getPersonaPopularity(); }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/engagement')
  async engagementMetrics() { return this.statsService.getEngagementMetrics(); }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('stats/retention')
  async retention(@Query('days') days?: string) {
    return this.statsService.getRetention(days ? parseInt(days, 10) : undefined);
  }

  // ── Users ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('users')
  async listUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('sort') sort?: string,
  ) {
    return this.userService.listUsers({ page: page ? parseInt(page, 10) : undefined, limit: limit ? parseInt(limit, 10) : undefined, search, role, sort });
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('users/export')
  async exportUsers(@Res() res: Response) {
    const data = await this.userService.exportUsers();
    const csv = this.toCSV(data);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=users.csv');
    res.send(csv);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('users/:id')
  async getUserDetail(@Param('id') id: string) {
    return this.userService.getUserDetail(id);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('users/:id/ban')
  async banUser(@Param('id') id: string, @Body() dto: BanDto, @Req() req: any) {
    return this.userService.banUser(req.user.id, id, dto.banned);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('users/:id/role')
  async changeRole(@Param('id') id: string, @Body() dto: RoleDto, @Req() req: any) {
    return this.userService.changeRole(req.user.id, id, dto.role);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('users/:id/reset-limits')
  async resetLimits(@Param('id') id: string, @Req() req: any) {
    return this.userService.resetLimits(req.user.id, id);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('users/:id/debates')
  async getUserDebates(
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.userService.getUserDebates(id, page ? parseInt(page, 10) : undefined, limit ? parseInt(limit, 10) : undefined);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete('users/:id')
  async deleteUser(@Param('id') id: string, @Req() req: any) {
    return this.userService.deleteUser(req.user.id, id);
  }

  // ── Debates ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('debates')
  async listDebates(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('mode') mode?: string,
    @Query('userId') userId?: string,
  ) {
    return this.debateAdminService.listDebates({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      status, mode, userId,
    });
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('debates/:id')
  async getDebateDetail(@Param('id') id: string) {
    return this.debateAdminService.getDebateDetail(id);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('debates/:id/force-end')
  async forceEndDebate(@Param('id') id: string, @Req() req: any) {
    return this.debateAdminService.forceEndDebate(req.user.id, id);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete('debates/:id')
  async deleteDebate(@Param('id') id: string, @Req() req: any) {
    return this.debateAdminService.deleteDebate(req.user.id, id);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('debates/:debateId/turns/:turnId/moderate')
  async moderateTurn(@Param('debateId') _debateId: string, @Param('turnId') turnId: string, @Req() req: any) {
    return this.debateAdminService.moderateTurn(req.user.id, turnId);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('debates/:id/export')
  async exportDebate(@Param('id') id: string) {
    return this.debateAdminService.exportDebate(id);
  }

  // ── Brainstorms ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('brainstorms')
  async listBrainstorms(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('userId') userId?: string,
  ) {
    return this.debateAdminService.listDebates({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      status,
      mode: 'brainstorm',
      userId,
    });
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('brainstorms/:id')
  async getBrainstormDetail(@Param('id') id: string) {
    return this.debateAdminService.getDebateDetail(id);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('brainstorms/:id/force-end')
  async forceEndBrainstorm(@Param('id') id: string, @Req() req: any) {
    return this.debateAdminService.forceEndDebate(req.user.id, id);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('brainstorms/:id/export')
  async exportBrainstorm(@Param('id') id: string) {
    return this.debateAdminService.exportDebate(id);
  }

  // ── System Config ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('config')
  async getAllConfig() {
    return this.configService.getAllConfig();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('config/:key')
  async getConfig(@Param('key') key: string) {
    return this.configService.getConfig(key);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('config')
  async setConfig(@Body() dto: ConfigDto, @Req() req: any) {
    return this.configService.setConfig(req.user.id, dto.key, dto.value, dto.description);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete('config/:key')
  async deleteConfig(@Param('key') key: string, @Req() req: any) {
    return this.configService.deleteConfig(req.user.id, key);
  }

  // ── Feature Flags ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('features')
  async getFeatureFlags() {
    return this.configService.getFeatureFlags();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('features')
  async setFeatureFlag(@Body() dto: FeatureFlagDto, @Req() req: any) {
    return this.configService.setFeatureFlag(req.user.id, dto.key, dto.enabled);
  }

  // ── Rate Limit Config ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('rate-limits')
  async getRateLimitConfig() {
    return this.configService.getRateLimitConfig();
  }

  // ── Reports / Moderation ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('reports')
  async listReports(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: ReportStatus,
    @Query('reason') reason?: ReportReason,
  ) {
    return this.configService.listReports({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      status,
      reason,
    });
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('reports/:id')
  async reviewReport(
    @Param('id') id: string,
    @Body() dto: ReportReviewDto,
    @Req() req: any,
  ) {
    return this.configService.reviewReport(req.user.id, id, dto.status, dto.adminNotes);
  }

  // ── Advanced Analytics ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('analytics/growth-trends')
  async getGrowthTrends(@Query('days') days?: string) {
    return this.analyticsService.getGrowthTrends(days ? parseInt(days, 10) : 30);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('analytics/funnel')
  async getFunnel() {
    return this.analyticsService.getFunnel();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('analytics/score-distribution')
  async getScoreDistribution() {
    return this.analyticsService.getScoreDistribution();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('analytics/debate-time-series')
  async getDebateTimeSeries(@Query('days') days?: string) {
    return this.analyticsService.getDebateTimeSeries(days ? parseInt(days, 10) : 30);
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('analytics/user-segments')
  async getUserSegments() {
    return this.analyticsService.getUserSegments();
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('analytics/ai-insights')
  async getAIInsights() {
    return this.analyticsService.getAIInsights();
  }

  // ── Notifications ──

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('notifications')
  async getNotifications(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('type') type?: string,
    @Query('priority') priority?: string,
    @Query('read') read?: string,
  ) {
    return this.notificationService.findFiltered({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      type: type as any,
      priority: priority as any,
      read: read !== undefined ? read === 'true' : undefined,
    });
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('notifications/unread-count')
  async getUnreadCount(@Req() req: any) {
    const count = await this.notificationService.getUnreadCount(req.user?.id);
    return { count };
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('notifications/:id/read')
  async markNotificationRead(@Param('id') id: string) {
    const ok = await this.notificationService.markRead(id);
    return { id, read: ok };
  }

  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('notifications/mark-all-read')
  async markAllNotificationsRead(@Req() req: any) {
    const count = await this.notificationService.markAllRead(req.user?.id);
    return { markedRead: count };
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

  // ── Helpers ──

  private toCSV(data: any[]): string {
    if (data.length === 0) return '';
    const headers = Object.keys(data[0]);
    const rows = data.map(row => headers.map(h => JSON.stringify(row[h] ?? '')).join(','));
    return [headers.join(','), ...rows].join('\n');
  }
}
