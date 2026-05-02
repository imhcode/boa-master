import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  RequestTimeoutException,
  Logger,
} from '@nestjs/common';
import { Observable, throwError, TimeoutError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';

// Default timeouts by route pattern
const TIMEOUT_CONFIG: Array<{ pattern: RegExp; timeoutMs: number }> = [
  { pattern: /\/debate\/(start|action|message)/, timeoutMs: 60_000 }, // LLM calls
  { pattern: /\/debate\/replay/, timeoutMs: 45_000 },
  { pattern: /\/brainstorm\/(start|history)/, timeoutMs: 120_000 }, // brainstorm start (no UUID)
  { pattern: /\/brainstorm\/[^/]+\/(action|synthesize|continue|end)/, timeoutMs: 120_000 }, // brainstorm with UUID
  { pattern: /\/history/, timeoutMs: 15_000 },
  { pattern: /\/leaderboard/, timeoutMs: 15_000 },
  { pattern: /\/persona/, timeoutMs: 10_000 },
  { pattern: /\/auth/, timeoutMs: 10_000 },
];

const DEFAULT_TIMEOUT_MS = 30_000;

@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Timeout');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const url = request.url ?? '';
    const method = request.method ?? '';

    const timeoutMs = this.getTimeoutForUrl(url);
    const routeLabel = `${method} ${url}`;

    return next.handle().pipe(
      timeout(timeoutMs),
      catchError((err: unknown) => {
        if (err instanceof TimeoutError) {
          this.logger.warn(
            `Timeout: ${routeLabel} exceeded ${timeoutMs}ms limit`,
          );
          return throwError(
            () => new RequestTimeoutException(
              `Request timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`,
            ),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  private getTimeoutForUrl(url: string): number {
    for (const { pattern, timeoutMs } of TIMEOUT_CONFIG) {
      if (pattern.test(url)) return timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }
}
