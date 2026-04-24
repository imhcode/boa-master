import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    // TODO: implement JWT validation with Passport
    const request = context.switchToHttp().getRequest();
    return true;
  }
}
