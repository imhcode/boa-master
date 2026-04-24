import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DebateController } from './debate.controller';
import { DebateService } from './debate.service';
import { Debate, Agent, Turn, Score } from '../entities';

@Module({
  imports: [TypeOrmModule.forFeature([Debate, Agent, Turn, Score])],
  controllers: [DebateController],
  providers: [DebateService],
  exports: [DebateService],
})
export class DebateModule {}
