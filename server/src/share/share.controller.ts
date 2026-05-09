import { Controller, Post, Get, Param, Res } from '@nestjs/common';
import { Response } from 'express';

import { Public } from '../auth/public.decorator';
import { ShareService } from './share.service';
import { renderBrainstormPage, renderDebatePage } from './landing-page';


@Controller('share')
export class ShareController {
  constructor(private readonly shareService: ShareService) {}

  @Public()
  @Post('/brainstorm/:id')

  async shareBrainstorm(@Param('id') id: string) {
    const { token, shareUrl } = await this.shareService.generateToken('brainstorm', id);
    return { token, shareUrl };
  }

  @Public()
  @Post('/debate/:id')

  async shareDebate(@Param('id') id: string) {
    const { token, shareUrl } = await this.shareService.generateToken('debate', id);
    return { token, shareUrl };
  }

  @Public()
  @Get(':token')

  async viewShared(
    @Param('token') token: string,
    @Res() res: Response,
  ) {
    const shared = await this.shareService.resolveToken(token, true);

    if (shared.session_type === 'brainstorm') {
      const data = await this.shareService.getBrainstormData(shared.session_id);
      const html = renderBrainstormPage(data as never, shared.view_count);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } else {
      const data = await this.shareService.getDebateData(shared.session_id);
      const html = renderDebatePage(data as never, shared.view_count);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    }
  }
}