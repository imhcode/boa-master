import {
  Controller,
  Post,
  Get,
  Body,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('guest')
  async createGuest() {
    return {
      ...(await this.authService.createGuest()),
      role: 'guest',
    };
  }

  @Public()
  @Post('login')
  async login(@Body() body: { userId: string }) {
    return this.authService.login(body.userId);
  }

  @Get('me')
  async getProfile(@Req() req: Request) {
    return this.authService.getUserProfile(req.user!.id);
  }

  @Post('upgrade')
  async upgrade(@Req() req: Request) {
    await this.authService.upgradeToPremium(req.user!.id);
    return { success: true, role: 'premium' };
  }

  @Public()
  @Get('check')
  async check(@Req() req: Request) {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return { valid: false, role: null };
    }

    const payload = this.authService.verifyToken(authHeader.slice(7));
    if (!payload) {
      return { valid: false, role: null };
    }

    return { valid: true, role: payload.role };
  }
}
