import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AdminGuard } from './admin.guard';
import { AdminOnly } from './admin-only.decorator';
import { AdminService } from './admin.service';
import { AuditLogService } from './audit-log.service';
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
  ) {}

  /**
   * Admin login. Returns JWT with admin role.
   * POST /admin/login
   */
  @Post('login')
  async login(@Body() dto: AdminLoginDto) {
    return this.adminService.loginAdmin(dto.email, dto.password);
  }

  /**
   * Dashboard overview.
   * GET /admin/dashboard
   */
  @AdminOnly()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @Get('dashboard')
  async dashboard() {
    return this.adminService.getDashboardOverview();
  }

  /**
   * Get audit logs.
   * GET /admin/audit-logs?page=1&limit=20&action=&targetType=
   */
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
