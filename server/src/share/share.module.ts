import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ShareController } from './share.controller';
import { ShareService } from './share.service';
import { SharedSession } from '../entities/shared-session.entity';
import { Debate } from '../entities/debate.entity';
import { Agent } from '../entities/agent.entity';
import { Turn } from '../entities/turn.entity';
import { Score } from '../entities/score.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([SharedSession, Debate, Agent, Turn, Score]),
  ],
  controllers: [ShareController],
  providers: [ShareService],
  exports: [ShareService],
})
export class ShareModule {}