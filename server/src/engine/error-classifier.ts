/**
 * BY ONE AYO — Error Classification
 * Structured error categories for code-layer recovery decisions.
 * Part of Control Flow Redesign (Plan 2026-05-08).
 */

export enum ErrorCategory {
  RATE_LIMIT = 'rate_limit',
  TIMEOUT = 'timeout',
  SERVER_ERROR = 'server_error',
  AUTH_FAILURE = 'auth_failure',
  INVALID_REQUEST = 'invalid_request',
  NETWORK_ERROR = 'network_error',
  PARSE_ERROR = 'parse_error',
  UNKNOWN = 'unknown',
}

/**
 * Classify an error by HTTP status code and message content.
 * Returns the error category for code-layer decision making.
 */
export function classifyError(status: number, message: string): ErrorCategory {
  const msg = message.toLowerCase();

  if (status === 429 || msg.includes('rate limit')) return ErrorCategory.RATE_LIMIT;
  if (status === 408 || msg.includes('timeout') || msg.includes('timed out')) return ErrorCategory.TIMEOUT;
  if (status === 401 || status === 403 || msg.includes('unauthorized') || msg.includes('forbidden')) return ErrorCategory.AUTH_FAILURE;
  if (status === 400 || status === 422 || msg.includes('invalid request') || msg.includes('bad request')) return ErrorCategory.INVALID_REQUEST;
  if (status >= 500 || msg.includes('server error') || msg.includes('502') || msg.includes('503')) return ErrorCategory.SERVER_ERROR;
  if (status === 0 || msg.includes('econnrefused') || msg.includes('enotfound') || msg.includes('network') || msg.includes('fetch failed')) return ErrorCategory.NETWORK_ERROR;

  return ErrorCategory.UNKNOWN;
}

/**
 * Determine if an error category is retryable.
 * Code-layer decision — no LLM involvement.
 */
export function isRetryable(category: ErrorCategory): boolean {
  switch (category) {
    case ErrorCategory.RATE_LIMIT:
    case ErrorCategory.TIMEOUT:
    case ErrorCategory.SERVER_ERROR:
    case ErrorCategory.NETWORK_ERROR:
    case ErrorCategory.UNKNOWN:  // Conservative: assume retryable
      return true;
    case ErrorCategory.AUTH_FAILURE:
    case ErrorCategory.INVALID_REQUEST:
    case ErrorCategory.PARSE_ERROR:
      return false;
  }
}

/**
 * Get a human-readable recovery strategy for an error category.
 */
export function getRecoveryStrategy(category: ErrorCategory): string {
  switch (category) {
    case ErrorCategory.RATE_LIMIT: return 'retry_with_backoff';
    case ErrorCategory.TIMEOUT: return 'retry_with_backoff';
    case ErrorCategory.SERVER_ERROR: return 'retry_with_fallback_model';
    case ErrorCategory.NETWORK_ERROR: return 'retry_with_backoff';
    case ErrorCategory.AUTH_FAILURE: return 'abort_permanent';
    case ErrorCategory.INVALID_REQUEST: return 'abort_with_validation_error';
    case ErrorCategory.PARSE_ERROR: return 'retry_with_stricter_prompt';
    case ErrorCategory.UNKNOWN: return 'retry_with_backoff';
  }
}
