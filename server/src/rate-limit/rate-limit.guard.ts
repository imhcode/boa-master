import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimitService } from './rate-limit.service';
import type { UserRole } from '../auth/auth.service';

// Custom decorator to mark routes as rate-limited
export const RATE_LIMITED = 'rateLimited';

export interface RequestUser {
  id: string;
  role: UserRole;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly rateLimitService: RateLimitService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    // Only apply to routes marked with @RateLimited() decorator
    const isRateLimited = this.reflector.get<boolean>(
      RATE_LIMITED,
      context.getHandler(),
    );
    if (!isRateLimited) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user as RequestUser | undefined;

    if (!user) {
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }

    // Premium users bypass rate limits
    if (user.role === 'premium') return true;

    const result = this.rateLimitService.checkDebateLimit(user.id, user.role);

    if (!result.allowed) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Daily debate limit reached',
          remaining: result.remaining,
          resetAt: result.resetAt,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
