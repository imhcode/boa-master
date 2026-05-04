import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.get<boolean>(
      'isPublic',
      context.getHandler(),
    );
    // For truly public endpoints (no auth needed at all), skip entirely
    if (isPublic) return true;

    // Skip JWT guard for WebSocket connections — auth is handled via handshake token
    const contextType = context.getType();
    if (contextType === 'ws') return true;

    // Skip for Socket.IO handshake endpoints (NestJS routes these as HTTP)
    const request = context.switchToHttp().getRequest();
    const path = request?.url ?? '';
    if (path.includes('/socket.io/')) return true;

    return super.canActivate(context);
  }

  /**
   * If no token is provided, attach null user instead of throwing 401.
   * This allows debate/brainstorm routes to work for both authenticated
   * users and guests — the controller's resolveUserId() handles fallback.
   */
  handleRequest(err: any, user: any) {
    // No error and we have a user — proceed normally
    if (!err && user) return user;
    // No token or invalid token — attach null user (guest mode)
    if (err && (err.name === 'UnauthorizedError' || err.message?.includes('jwt') || err.status === 401)) {
      return null;
    }
    // No token provided (err=null, user=null) — guest mode
    if (!err && !user) return null;
    // Unexpected error — propagate
    throw err;
  }
}
