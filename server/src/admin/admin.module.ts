import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminGuard } from './admin.guard';
import { AuditLogService } from './audit-log.service';
import { StatsService } from './stats.service';
import { UserService } from './user.service';
import { DebateAdminService } from './debate-admin.service';
import { ConfigService } from './config.service';
import { AuditLog } from './audit-log.entity';
import { SystemConfig } from './system-config.entity';
import { Report } from './report.entity';
import { Notification } from './notification.entity';
import { NotificationService } from './notification.service';
import { AnalyticsService } from './analytics.service';
import { User } from '../entities/user.entity';
import { Debate } from '../entities/debate.entity';
import { Score } from '../entities/score.entity';
import { Agent } from '../entities/agent.entity';
import { Turn } from '../entities/turn.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuditLog, SystemConfig, Report, Notification, User, Debate, Score, Agent, Turn]),
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
        signOptions: { expiresIn: '30d' },
      }),
    }),
  ],
  controllers: [AdminController],
  providers: [AdminService, AdminGuard, AuditLogService, StatsService, UserService, DebateAdminService, ConfigService, NotificationService, AnalyticsService],
  exports: [AdminService, AuditLogService, AdminGuard, StatsService, UserService, DebateAdminService, ConfigService, NotificationService, AnalyticsService],
})
export class AdminModule {}
