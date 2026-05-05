import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { VerifyPinDto } from './dto/verify-pin.dto';
import { ResendPinDto } from './dto/resend-pin.dto';
import { LinkEmailDto } from './dto/link-email.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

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
  async login(@Body() dto: LoginDto) {
    return this.authService.loginWithEmail(dto.email, dto.password);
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

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto.email, dto.password, dto.displayName);
  }

  @Public()
  @Post('google')
  async googleAuth(@Body() dto: GoogleAuthDto) {
    return this.authService.googleAuth(dto.idToken);
  }

  @Public()
  @Post('verify-pin')
  async verifyPin(@Body() dto: VerifyPinDto) {
    return this.authService.verifyPin(dto.email, dto.pin);
  }

  @Public()
  @Post('resend-pin')
  async resendPin(@Body() dto: ResendPinDto) {
    return this.authService.resendPin(dto.email);
  }

  @Post('link-email')
  async linkEmail(@Req() req: Request, @Body() dto: LinkEmailDto) {
    return this.authService.linkEmail(req.user!.id, dto.email, dto.password);
  }

  @Post('link-google')
  async linkGoogle(@Req() req: Request, @Body() dto: GoogleAuthDto) {
    return this.authService.linkGoogle(req.user!.id, dto.idToken);
  }

  /**
   * Update profile (display name, avatar).
   * PATCH /auth/profile
   */
  @Patch('profile')
  async updateProfile(@Req() req: Request, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(req.user!.id, dto);
  }
}
