import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Debate as DebateEntity, Agent as AgentEntity, Turn as TurnEntity } from '../entities';
import { BrainstormService } from './brainstorm.service';
import { BrainstormController } from './brainstorm.controller';
import { RateLimitModule } from '../rate-limit/rate-limit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DebateEntity,
      AgentEntity,
      TurnEntity,
    ]),
    RateLimitModule,
  ],
  controllers: [BrainstormController],
  providers: [BrainstormService],
  exports: [BrainstormService],
})
export class BrainstormModule {}
