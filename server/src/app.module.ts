import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/auth.guard';
import { DebateModule } from './debate/debate.module';
import { PersonaModule } from './persona/persona.module';
import { HistoryModule } from './history/history.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { WebsocketModule } from './websocket/websocket.module';
import { RateLimitModule } from './rate-limit/rate-limit.module';
import { HealthModule } from './common/health/health.module';
import { BrainstormModule } from './brainstorm/brainstorm.module';
import { EmailModule } from './email/email.module';
import { AdminModule } from './admin/admin.module';
import { ShareModule } from './share/share.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres' as const,
        url: configService.get<string>('DATABASE_URL'),
        autoLoadEntities: true,
        synchronize: configService.get<string>('NODE_ENV') !== 'production',
        logging: configService.get<string>('NODE_ENV') !== 'production',
      }),
      inject: [ConfigService],
    }),
    AuthModule,
    DebateModule,
    PersonaModule,
    HistoryModule,
    LeaderboardModule,
    WebsocketModule,
    RateLimitModule,
    HealthModule,
    BrainstormModule,
    EmailModule,
    AdminModule,
    ShareModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class AppModule {}
