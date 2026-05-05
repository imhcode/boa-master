import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes, randomInt } from 'crypto';
import * as bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { User, AuthProvider } from '../entities';
import { EmailService } from '../email/email.service';

export type UserRole = 'guest' | 'user' | 'premium' | 'admin';

export type TokenPayload = {
  sub: string;
  role: UserRole;
  auth_provider: AuthProvider;
  is_verified: boolean;
};

export type VerifiedToken = {
  userId: string;
  role: UserRole;
  auth_provider: AuthProvider;
  is_verified: boolean;
};

function getRole(user: User): UserRole {
  if (user.role === 'admin') return 'admin';
  if (user.is_premium) return 'premium';
  if (user.is_guest) return 'guest';
  return 'user';
}

@Injectable()
export class AuthService {
  private googleClient: OAuth2Client | null = null;

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {
    const clientId = this.configService.get<string>('GOOGLE_CLIENT_ID');
    if (clientId) {
      this.googleClient = new OAuth2Client(clientId);
    }
  }

  generateGuestId(): string {
    return `guest_${randomBytes(4).toString('hex')}`;
  }

  async createGuest(): Promise<{ userId: string; token: string }> {
    const guestId = this.generateGuestId();

    const user = this.userRepo.create({
      display_name: guestId,
      is_guest: true,
      is_premium: false,
      is_verified: true,
      auth_provider: 'guest',
    });
    await this.userRepo.save(user);

    const token = this.generateToken(user);
    return { userId: user.id, token };
  }

  async loginWithEmail(
    email: string,
    password: string,
  ): Promise<{
    token: string;
    role: UserRole;
    user: {
      id: string;
      display_name: string;
      email: string | null;
      avatar_url: string | null;
    };
  }> {
    const user = await this.userRepo.findOne({ where: { email } });

    if (!user || !user.password_hash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.is_verified) {
      throw new UnauthorizedException('Please verify your email first');
    }

    const token = this.generateToken(user);
    return {
      token,
      role: getRole(user),
      user: {
        id: user.id,
        display_name: user.display_name,
        email: user.email,
        avatar_url: user.avatar_url,
      },
    };
  }

  async register(
    email: string,
    password: string,
    displayName: string,
  ): Promise<{ userId: string; token: string; needsVerification: boolean }> {
    const existing = await this.userRepo.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const password_hash = await bcrypt.hash(password, 12);
    const pin = String(randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    const user = this.userRepo.create({
      email,
      password_hash,
      display_name: displayName,
      is_guest: false,
      is_premium: false,
      is_verified: false,
      auth_provider: 'email',
      verification_pin: pin,
      verification_pin_expires_at: expiresAt,
    });
    await this.userRepo.save(user);

    await this.emailService.sendVerificationPin(email, pin, displayName);

    const token = this.generateToken(user);
    return { userId: user.id, token, needsVerification: true };
  }

  async googleAuth(
    idToken: string,
  ): Promise<{
    token: string;
    role: UserRole;
    isNewUser: boolean;
    user: {
      id: string;
      display_name: string;
      email: string | null;
      avatar_url: string | null;
    };
  }> {
    if (!this.googleClient) {
      throw new BadRequestException('Google OAuth is not configured');
    }

    let ticket;
    try {
      ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: this.configService.get<string>('GOOGLE_CLIENT_ID'),
      });
    } catch {
      throw new UnauthorizedException('Invalid Google token');
    }
    const payload = ticket.getPayload();
    if (!payload) {
      throw new UnauthorizedException('Invalid Google token');
    }

    const googleId = payload.sub;
    const email = payload.email ?? null;
    const name = payload.name ?? 'Google User';
    const picture = payload.picture ?? null;

    let user = await this.userRepo.findOne({ where: { google_id: googleId } });

    if (user) {
      // Existing Google user — update avatar if changed
      if (picture && picture !== user.avatar_url) {
        user.avatar_url = picture;
        await this.userRepo.save(user);
      }
    } else {
      // Check if user exists by email (but no google_id — linking case)
      if (email) {
        user = await this.userRepo.findOne({ where: { email } });
      }

      if (user) {
        user.google_id = googleId;
        user.auth_provider = 'google';
        user.is_verified = true;
        user.is_guest = false;
        if (picture) user.avatar_url = picture;
        if (name) user.display_name = name;
        await this.userRepo.save(user);
      } else {
        // New user
        user = this.userRepo.create({
          email,
          google_id: googleId,
          display_name: name,
          avatar_url: picture,
          is_guest: false,
          is_premium: false,
          is_verified: true,
          auth_provider: 'google',
        });
        await this.userRepo.save(user);
      }
    }

    const token = this.generateToken(user);
    return {
      token,
      role: getRole(user),
      isNewUser: user.created_at.getTime() > Date.now() - 5000,
      user: {
        id: user.id,
        display_name: user.display_name,
        email: user.email,
        avatar_url: user.avatar_url,
      },
    };
  }

  async verifyPin(
    email: string,
    pin: string,
  ): Promise<{ success: boolean; token: string }> {
    const user = await this.userRepo.findOne({ where: { email } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.verification_pin || user.verification_pin !== pin) {
      throw new BadRequestException('Invalid PIN');
    }

    if (
      !user.verification_pin_expires_at ||
      user.verification_pin_expires_at < new Date()
    ) {
      throw new BadRequestException('PIN has expired');
    }

    user.is_verified = true;
    user.verification_pin = null;
    user.verification_pin_expires_at = null;
    await this.userRepo.save(user);

    const token = this.generateToken(user);
    return { success: true, token };
  }

  async resendPin(email: string): Promise<{ success: boolean }> {
    const user = await this.userRepo.findOne({ where: { email } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (user.is_verified) {
      throw new BadRequestException('Email is already verified');
    }

    const pin = String(randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    user.verification_pin = pin;
    user.verification_pin_expires_at = expiresAt;
    await this.userRepo.save(user);

    await this.emailService.sendVerificationPin(email, pin, user.display_name);
    return { success: true };
  }

  async linkEmail(
    userId: string,
    email: string,
    password: string,
  ): Promise<{ success: boolean; needsVerification: boolean }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.is_guest) {
      throw new BadRequestException('Only guest accounts can link email');
    }

    const existing = await this.userRepo.findOne({ where: { email } });
    if (existing && existing.id !== userId) {
      throw new ConflictException('Email already registered');
    }

    const password_hash = await bcrypt.hash(password, 12);
    const pin = String(randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    user.email = email;
    user.password_hash = password_hash;
    user.auth_provider = 'email';
    user.is_verified = false;
    user.is_guest = false;
    user.verification_pin = pin;
    user.verification_pin_expires_at = expiresAt;
    await this.userRepo.save(user);

    await this.emailService.sendVerificationPin(email, pin, user.display_name);
    return { success: true, needsVerification: true };
  }

  async linkGoogle(
    userId: string,
    idToken: string,
  ): Promise<{ success: boolean }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.is_guest) {
      throw new BadRequestException('Only guest accounts can link Google');
    }

    if (!this.googleClient) {
      throw new BadRequestException('Google OAuth is not configured');
    }

    let ticket;
    try {
      ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: this.configService.get<string>('GOOGLE_CLIENT_ID'),
      });
    } catch {
      throw new UnauthorizedException('Invalid Google token');
    }
    const payload = ticket.getPayload();
    if (!payload) {
      throw new UnauthorizedException('Invalid Google token');
    }

    const googleId = payload.sub;

    const existingByGoogle = await this.userRepo.findOne({
      where: { google_id: googleId },
    });
    if (existingByGoogle && existingByGoogle.id !== userId) {
      throw new ConflictException(
        'Google account already linked to another user',
      );
    }

    user.google_id = googleId;
    user.email = payload.email ?? user.email;
    user.display_name = payload.name ?? user.display_name;
    user.avatar_url = payload.picture ?? user.avatar_url;
    user.auth_provider = 'google';
    user.is_verified = true;
    user.is_guest = false;
    await this.userRepo.save(user);

    return { success: true };
  }

  async validateUser(userId: string): Promise<User | null> {
    return this.userRepo.findOne({ where: { id: userId } });
  }

  generateToken(user: User): string {
    const payload: TokenPayload = {
      sub: user.id,
      role: getRole(user),
      auth_provider: user.auth_provider,
      is_verified: user.is_verified,
    };
    return this.jwtService.sign(payload, { expiresIn: '30d' });
  }

  verifyToken(token: string): VerifiedToken | null {
    try {
      const payload = this.jwtService.verify<TokenPayload>(token);
      return {
        userId: payload.sub,
        role: payload.role,
        auth_provider: payload.auth_provider,
        is_verified: payload.is_verified,
      };
    } catch {
      return null;
    }
  }

  async upgradeToPremium(userId: string): Promise<void> {
    await this.userRepo.update(userId, { is_premium: true });
  }

  async updateProfile(
    userId: string,
    dto: { displayName?: string; avatarEmoji?: string },
  ): Promise<{
    success: boolean;
    displayName: string;
    avatarEmoji: string | null;
  }> {
    const user = await this.validateUser(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (dto.displayName) {
      // Sanitize: strip HTML/tags, trim, truncate
      const clean = dto.displayName
        .replace(/<[^>]*>/g, '')
        .replace(/[<>"'&]/g, '')
        .trim()
        .slice(0, 30);
      if (clean.length < 2) {
        throw new BadRequestException('Display name must be at least 2 characters');
      }
      user.display_name = clean;
    }

    if (dto.avatarEmoji !== undefined) {
      // Store emoji in avatar_url field with prefix "emoji:" for backwards compat
      user.avatar_url = dto.avatarEmoji ? `emoji:${dto.avatarEmoji}` : null;
    }

    await this.userRepo.save(user);

    return {
      success: true,
      displayName: user.display_name,
      avatarEmoji: user.avatar_url?.startsWith('emoji:') ? user.avatar_url.slice(6) : null,
    };
  }

  async getUserProfile(
    userId: string,
  ): Promise<{
    id: string;
    displayName: string;
    email: string | null;
    role: UserRole;
    isVerified: boolean;
    isPremium: boolean;
    authProvider: string;
    totalXP: number;
    level: number;
    debatesCount: number;
    avatarEmoji: string | null;
    createdAt: Date;
  }> {
    const user = await this.validateUser(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      id: user.id,
      displayName: user.display_name || (getRole(user) === 'guest' ? 'Guest User' : 'User'),
      email: user.email,
      role: getRole(user),
      isVerified: user.is_verified,
      isPremium: user.is_premium,
      authProvider: user.auth_provider,
      totalXP: user.xp,
      level: user.level,
      debatesCount: user.debates_completed,
      avatarEmoji: user.avatar_url?.startsWith('emoji:') ? user.avatar_url.slice(6) : null,
      createdAt: user.created_at,
    };
  }
}
