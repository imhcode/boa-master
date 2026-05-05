import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminGuard } from './admin.guard';
import { AuditLogService } from './audit-log.service';
import { StatsService } from './stats.service';
import { UserService } from './user.service';
import { AuditLog } from './audit-log.entity';
import { User } from '../entities/user.entity';
import { Debate } from '../entities/debate.entity';
import { Score } from '../entities/score.entity';
import { Agent } from '../entities/agent.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuditLog, User, Debate, Score, Agent]),
    JwtModule.register({}), // uses global secret from auth module
  ],
  controllers: [AdminController],
  providers: [AdminService, AdminGuard, AuditLogService, StatsService, UserService],
  exports: [AdminService, AuditLogService, AdminGuard, StatsService, UserService],
})
export class AdminModule {}
