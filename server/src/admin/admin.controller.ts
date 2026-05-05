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
import type { AuditAction, AuditTargetType } from './audit-log.entity';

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

@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly auditLog: AuditLogService,
    private readonly statsService: StatsService,
    private readonly userService: UserService,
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
