import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ADMIN_KEY } from './admin-only.decorator';

/**
 * Guard that checks if the authenticated user has admin role.
 * Must be placed AFTER JwtAuthGuard so req.user is populated.
 *
 * Flow:
 * 1. JwtAuthGuard runs first → attaches user (or null for guests)
 * 2. AdminGuard checks if @AdminOnly() decorator is present
 * 3. If present, verifies user.role === 'admin'
 * 4. If not admin → 403 Forbidden
 * 5. If no user (guest) → 403 Forbidden
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requireAdmin = this.reflector.get<boolean>(
      ADMIN_KEY,
      context.getHandler(),
    );

    // If no @AdminOnly() decorator, allow through
    if (!requireAdmin) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Authentication required for admin access');
    }

    if (user.role !== 'admin') {
      throw new ForbiddenException('Admin access required');
    }

    return true;
  }
}
