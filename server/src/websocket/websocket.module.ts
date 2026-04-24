import { Module } from '@nestjs/common';
import { WebsocketGateway } from './websocket.gateway';
import { DebateModule } from '../debate/debate.module';

@Module({
  imports: [DebateModule],
  providers: [WebsocketGateway],
  exports: [WebsocketGateway],
})
export class WebsocketModule {}
