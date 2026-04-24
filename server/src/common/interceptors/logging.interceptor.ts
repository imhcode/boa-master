import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

// Routes to skip from logging
const SKIP_PATTERNS: RegExp[] = [
  /\/health/,
  /\/metrics/,
];

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const { method, url } = request;
    const now = Date.now();

    // Skip health check / metrics endpoints
    if (SKIP_PATTERNS.some((p) => p.test(url))) {
      return next.handle();
    }

    const userAgent = request.headers?.['user-agent'] ?? '-';

    return next.handle().pipe(
      tap({
        next: () => {
          const response = context.switchToHttp().getResponse();
          const statusCode = response.statusCode;
          const duration = Date.now() - now;

          const logLevel = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'log';
          this.logger[logLevel](
            `${method} ${url} ${statusCode} ${duration}ms — ${userAgent}`,
          );
        },
        error: () => {
          const duration = Date.now() - now;
          this.logger.error(
            `${method} ${url} ERR ${duration}ms — ${userAgent}`,
          );
        },
      }),
    );
  }
}
