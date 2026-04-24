import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseConfig } from './config/database.config';
import { AuthModule } from './auth/auth.module';
import { DebateModule } from './debate/debate.module';
import { PersonaModule } from './persona/persona.module';
import { HistoryModule } from './history/history.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { WebsocketModule } from './websocket/websocket.module';

@Module({
  imports: [
    TypeOrmModule.forRoot(databaseConfig),
    AuthModule,
    DebateModule,
    PersonaModule,
    HistoryModule,
    LeaderboardModule,
    WebsocketModule,
  ],
})
export class AppModule {}
