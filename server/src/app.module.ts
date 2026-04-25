import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD } from '@nestjs/core';
import { databaseConfig } from './config/database.config';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/auth.guard';
import { DebateModule } from './debate/debate.module';
import { PersonaModule } from './persona/persona.module';
import { HistoryModule } from './history/history.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { WebsocketModule } from './websocket/websocket.module';
import { RateLimitModule } from './rate-limit/rate-limit.module';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from './common/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRoot(databaseConfig),
    AuthModule,
    DebateModule,
    PersonaModule,
    HistoryModule,
    LeaderboardModule,
    WebsocketModule,
    RateLimitModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class AppModule {}
