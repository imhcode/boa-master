import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { User } from '../entities';

export type UserRole = 'guest' | 'user' | 'premium';

function getRole(user: User): UserRole {
  if (user.is_premium) return 'premium';
  if (user.is_guest) return 'guest';
  return 'user';
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  generateGuestId(): string {
    return `guest_${randomBytes(4).toString('hex')}`;
  }

  async createGuest(): Promise<{ userId: string; token: string }> {
    const guestId = this.generateGuestId();

    const user = this.userRepo.create({
      display_name: guestId,
      is_guest: true,
      is_premium: false,
    });
    await this.userRepo.save(user);

    const token = this.generateToken(user.id, 'guest');
    return { userId: user.id, token };
  }

  async login(userId: string): Promise<{ token: string; role: UserRole }> {
    const user = await this.validateUser(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const token = this.generateToken(user.id, getRole(user));
    return { token, role: getRole(user) };
  }

  async validateUser(userId: string): Promise<User | null> {
    return this.userRepo.findOne({ where: { id: userId } });
  }

  generateToken(userId: string, role: UserRole): string {
    return this.jwtService.sign({ sub: userId, role }, { expiresIn: '30d' });
  }

  verifyToken(token: string): { userId: string; role: UserRole } | null {
    try {
      const payload = this.jwtService.verify<{ sub: string; role: UserRole }>(
        token,
      );
      return { userId: payload.sub, role: payload.role };
    } catch {
      return null;
    }
  }

  async upgradeToPremium(userId: string): Promise<void> {
    await this.userRepo.update(userId, { is_premium: true });
  }

  async getUserProfile(
    userId: string,
  ): Promise<{
    id: string;
    role: UserRole;
    totalXP: number;
    level: number;
    debatesCount: number;
    createdAt: Date;
  }> {
    const user = await this.validateUser(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      id: user.id,
      role: getRole(user),
      totalXP: user.xp,
      level: user.level,
      debatesCount: user.debates_completed,
      createdAt: user.created_at,
    };
  }
}
