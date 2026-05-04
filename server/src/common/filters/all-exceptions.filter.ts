import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

interface ErrorResponseBody {
  statusCode: number;
  message: string;
  error: string;
  timestamp: string;
  path: string;
  retryable?: boolean;
  rateLimit?: { limit: number; remaining: number; resetIn: number };
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status: number;
    let message: string;
    let error: string;
    let retryable = false;
    let rateLimit: ErrorResponseBody['rateLimit'] = undefined;

    // ── Classify exception type ──

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resp = exceptionResponse as Record<string, unknown>;
        message = (resp.message as string) ?? exception.message;
        // Handle class-validator array messages
        if (Array.isArray(resp.message)) {
          message = resp.message.join('; ');
        }
      } else {
        message = exception.message;
      }

      // Categorize
      if (status === HttpStatus.TOO_MANY_REQUESTS) {
        error = 'RATE_LIMITED';
        retryable = true;
        // Extract rate limit info from headers if present
        const resp = exception.getResponse();
        if (typeof resp === 'object' && resp !== null) {
          const data = resp as Record<string, unknown>;
          if (data.limit || data.remaining || data.resetIn) {
            rateLimit = {
              limit: (data.limit as number) ?? 0,
              remaining: (data.remaining as number) ?? 0,
              resetIn: (data.resetIn as number) ?? 0,
            };
          }
        }
      } else if (status === HttpStatus.REQUEST_TIMEOUT) {
        error = 'TIMEOUT';
        retryable = true;
      } else if (status === HttpStatus.BAD_REQUEST) {
        error = 'BAD_REQUEST';
      } else if (status === HttpStatus.UNAUTHORIZED) {
        error = 'AUTH_ERROR';
      } else if (status === HttpStatus.FORBIDDEN) {
        error = 'FORBIDDEN';
      } else if (status === HttpStatus.NOT_FOUND) {
        error = 'NOT_FOUND';
      } else if (status >= 500) {
        error = 'SERVER_ERROR';
        retryable = true;
      } else {
        error = 'HTTP_ERROR';
      }
    } else if (this.isLLMError(exception)) {
      // LLM errors from the engine
      status = HttpStatus.SERVICE_UNAVAILABLE;
      message = (exception as any).message ?? 'AI service temporarily unavailable';
      error = 'LLM_ERROR';
      retryable = (exception as any).retryable ?? true;

      this.logger.error(
        `LLM Error: code=${(exception as any).code} model=${(exception as any).model} ` +
        `retryable=${retryable} msg="${message}"`,
      );
    } else if (this.isDBError(exception)) {
      // Database errors
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      message = 'Database operation failed';
      error = 'DB_ERROR';
      retryable = true;

      this.logger.error(
        `DB Error: ${(exception as any).code ?? 'UNKNOWN'} — ${(exception as any).message}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else if (exception instanceof Error) {
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      message = 'Internal server error';
      error = 'INTERNAL_ERROR';

      this.logger.error(
        `Unhandled Error: ${exception.message}`,
        exception.stack,
      );
    } else {
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      message = 'An unexpected error occurred';
      error = 'UNKNOWN_ERROR';

      // Log whatever was thrown for debugging
      this.logger.warn(
        `Non-Error thrown: type=${typeof exception} value=${JSON.stringify(exception)}`,
      );
      if (exception instanceof Error) {
        this.logger.error(exception.stack);
      }
    }

    // ── Structured log ──

    this.logger.error(
      `${status} [${error}] ${request.method} ${request.url} — ${message}`,
      exception instanceof Error ? exception.stack : undefined,
    );

    // ── Response ──

    const body: ErrorResponseBody = {
      statusCode: status,
      message,
      error,
      timestamp: new Date().toISOString(),
      path: request.url,
      retryable,
    };

    if (rateLimit) {
      body.rateLimit = rateLimit;
    }

    response.status(status).json(body);
  }

  // ── Error type detection ──

  private isLLMError(exception: unknown): boolean {
    if (typeof exception !== 'object' || exception === null) return false;
    const obj = exception as Record<string, unknown>;
    return (
      obj.name === 'LLMError' ||
      obj.code === 'ALL_MODELS_FAILED' ||
      obj.code === 'RATE_LIMITED' ||
      obj.code === 'TIMEOUT' ||
      obj.code === 'MODEL_ERROR'
    );
  }

  private isDBError(exception: unknown): boolean {
    if (typeof exception !== 'object' || exception === null) return false;
    const obj = exception as Record<string, unknown>;
    // TypeORM / PostgreSQL error codes
    const dbCodes = [
      '23505', // unique_violation
      '23503', // foreign_key_violation
      '23502', // not_null_violation
      '08001', // connection error
      '08006', // connection failure
      '08004', // rejected connection
      '57P01', // admin shutdown
      '57P02', // crash shutdown
      '53300', // too many connections
      '54000', // statement timeout
    ];
    return (
      obj.code !== undefined &&
      (dbCodes.includes(obj.code as string) || obj.name === 'QueryFailedError')
    );
  }
}
