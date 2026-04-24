import { Controller } from '@nestjs/common';
import { DebateService } from './debate.service';

@Controller('debate')
export class DebateController {
  constructor(private readonly debateService: DebateService) {}
}
