// ============================================================
// BY ONE AYO — Client-side Error Handler Utilities
// Parse errors, provide user-friendly messages, classify retryability
// ============================================================

// --- Error Types ---

export type ErrorType =
  | 'network_error'
  | 'timeout'
  | 'server_error'
  | 'auth_error'
  | 'rate_limited'
  | 'not_found'
  | 'validation_error'
  | 'unknown';

export interface ParsedError {
  type: ErrorType;
  message: string;
  retryable: boolean;
  code: string | null;
  originalMessage: string;
}

// --- Parse Error ---

export function parseError(error: unknown): ParsedError {
  // Native fetch Error
  if (error instanceof TypeError && error.message === 'Network request failed') {
    return {
      type: 'network_error',
      message: getErrorMessage('network_error'),
      retryable: true,
      code: null,
      originalMessage: error.message,
    };
  }

  // Socket.IO error
  if (isSocketError(error)) {
    const description = (error as Record<string, unknown>).description as string | undefined;
    if (description === 'transport error' || description === 'transport close') {
      return {
        type: 'network_error',
        message: getErrorMessage('network_error'),
        retryable: true,
        code: (error as Record<string, unknown>).type as string ?? null,
        originalMessage: String(error),
      };
    }
  }

  // HTTP-like error response (from fetch or API calls)
  if (isHttpError(error)) {
    const httpError = error as Record<string, unknown>;
    const status = httpError.statusCode as number ?? httpError.status as number ?? 0;
    const serverMessage = httpError.message as string | undefined;

    if (status === 401 || status === 403) {
      return {
        type: 'auth_error',
        message: getErrorMessage('auth_error'),
        retryable: false,
        code: String(status),
        originalMessage: serverMessage ?? String(error),
      };
    }

    if (status === 408 || status === 504) {
      return {
        type: 'timeout',
        message: getErrorMessage('timeout'),
        retryable: true,
        code: String(status),
        originalMessage: serverMessage ?? String(error),
      };
    }

    if (status === 429) {
      return {
        type: 'rate_limited',
        message: getErrorMessage('rate_limited'),
        retryable: true,
        code: String(status),
        originalMessage: serverMessage ?? String(error),
      };
    }

    if (status === 404) {
      return {
        type: 'not_found',
        message: getErrorMessage('not_found'),
        retryable: false,
        code: String(status),
        originalMessage: serverMessage ?? String(error),
      };
    }

    if (status === 400) {
      return {
        type: 'validation_error',
        message: serverMessage ?? getErrorMessage('validation_error'),
        retryable: false,
        code: String(status),
        originalMessage: serverMessage ?? String(error),
      };
    }

    if (status >= 500) {
      return {
        type: 'server_error',
        message: getErrorMessage('server_error'),
        retryable: true,
        code: String(status),
        originalMessage: serverMessage ?? String(error),
      };
    }
  }

  // Error object with a code property
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();

    if (msg.includes('network') || msg.includes('fetch') || msg.includes('connect')) {
      return {
        type: 'network_error',
        message: getErrorMessage('network_error'),
        retryable: true,
        code: null,
        originalMessage: error.message,
      };
    }

    if (msg.includes('timeout') || msg.includes('timed out')) {
      return {
        type: 'timeout',
        message: getErrorMessage('timeout'),
        retryable: true,
        code: null,
        originalMessage: error.message,
      };
    }

    if (msg.includes('rate limit') || msg.includes('429') || msg.includes('too many')) {
      return {
        type: 'rate_limited',
        message: getErrorMessage('rate_limited'),
        retryable: true,
        code: null,
        originalMessage: error.message,
      };
    }

    if (msg.includes('unauthorized') || msg.includes('401') || msg.includes('auth')) {
      return {
        type: 'auth_error',
        message: getErrorMessage('auth_error'),
        retryable: false,
        code: null,
        originalMessage: error.message,
      };
    }

    return {
      type: 'unknown',
      message: getErrorMessage('unknown'),
      retryable: false,
      code: null,
      originalMessage: error.message,
    };
  }

  // Fallback
  return {
    type: 'unknown',
    message: getErrorMessage('unknown'),
    retryable: false,
    code: null,
    originalMessage: String(error),
  };
}

// --- Get User-Friendly Message ---

export function getErrorMessage(type: ErrorType): string {
  const messages: Record<ErrorType, string> = {
    network_error: 'No internet connection. Check your connection and try again.',
    timeout: 'Request timed out. The server took too long to respond.',
    server_error: 'Something went wrong on our end. Please try again.',
    auth_error: 'Session expired. Please sign in again.',
    rate_limited: 'Too many requests. Please wait a moment before trying again.',
    not_found: 'The requested resource was not found.',
    validation_error: 'Invalid request. Please check your input.',
    unknown: 'An unexpected error occurred. Please try again.',
  };
  return messages[type];
}

// --- Check Retryability ---

export function isErrorRetryable(type: ErrorType): boolean {
  return type === 'network_error' || type === 'timeout' || type === 'server_error' || type === 'rate_limited';
}

// --- Helpers ---

function isHttpError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const obj = error as Record<string, unknown>;
  return (
    typeof obj.statusCode === 'number' ||
    typeof obj.status === 'number'
  );
}

function isSocketError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const obj = error as Record<string, unknown>;
  return typeof obj.type === 'string' && obj.context === 'socket';
}
