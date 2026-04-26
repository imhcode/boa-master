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
}
