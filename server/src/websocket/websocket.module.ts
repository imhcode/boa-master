import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { WebsocketGateway } from './websocket.gateway';
import { DebateModule } from '../debate/debate.module';
import { BrainstormModule } from '../brainstorm/brainstorm.module';

@Module({
  imports: [
    DebateModule,
    BrainstormModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
      }),
    }),
  ],
  providers: [WebsocketGateway],
  exports: [WebsocketGateway],
})
export class WebsocketModule {}
