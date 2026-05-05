import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminGuard } from './admin.guard';
import { AuditLogService } from './audit-log.service';
import { AuditLog } from './audit-log.entity';
import { User } from '../entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuditLog, User]),
    JwtModule.register({}), // uses global secret from auth module
  ],
  controllers: [AdminController],
  providers: [AdminService, AdminGuard, AuditLogService],
  exports: [AdminService, AuditLogService, AdminGuard],
})
export class AdminModule {}
