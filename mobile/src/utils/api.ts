// ============================================================
// BY ONE AYO — API Client Utility
// Centralized fetch wrapper with auth, error handling, and retry
// ============================================================

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1000;

// ─── Types ────────────────────────────────────────────────────

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  timeout?: number;
}

interface ApiResponse<T = unknown> {
  data: T;
  status: number;
}

class ApiError extends Error {
  status: number;
  retryable: boolean;

  constructor(status: number, message: string, retryable = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryable = retryable;
  }
}

// ─── Token Management ────────────────────────────────────────

let tokenCache: string | null = null;

async function getToken(): Promise<string | null> {
  if (tokenCache) return tokenCache;

  try {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    tokenCache = await AsyncStorage.getItem('auth_token');
    return tokenCache;
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  tokenCache = token;
}

// ─── Fetch Wrapper ───────────────────────────────────────────

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function request<T = unknown>(
  path: string,
  options: ApiOptions = {},
): Promise<ApiResponse<T>> {
  const {
    method = 'GET',
    body,
    headers = {},
    skipAuth = false,
    timeout = 15000,
  } = options;

  const url = `${BASE_URL}${path}`;

  // Build headers
  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...headers,
  };

  // Add auth token
  if (!skipAuth) {
    const token = await getToken();
    if (token) {
      requestHeaders['Authorization'] = `Bearer ${token}`;
    }
  }

  const fetchOptions: RequestInit = {
    method,
    headers: requestHeaders,
    body: body ? JSON.stringify(body) : undefined,
  };

  // Retry loop
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetchWithTimeout(url, fetchOptions, timeout);

      // Handle 401 — redirect to auth
      if (response.status === 401 && !skipAuth) {
        tokenCache = null;
        try {
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          await AsyncStorage.removeItem('auth_token');
        } catch {
          // Ignore storage errors
        }
        // Trigger auth store logout (accessible outside React via getState)
        try {
          const { useAuthStore } = require('../store/authStore');
          useAuthStore.getState().logout();
        } catch {
          // Ignore if store not available
        }
        throw new ApiError(401, 'Unauthorized — please log in again', false);
      }

      // Parse response
      const text = await response.text();
      let data: T;

      try {
        data = JSON.parse(text) as T;
      } catch {
        throw new ApiError(response.status, `Invalid JSON response: ${text.slice(0, 100)}`, response.status >= 500);
      }

      if (!response.ok) {
        const errorData = data as Record<string, unknown>;
        const message = typeof errorData === 'object' && errorData !== null
          ? (errorData.message as string) || response.statusText
          : response.statusText;
        throw new ApiError(response.status, message, response.status >= 500);
      }

      return { data, status: response.status };
    } catch (error) {
      lastError = error as Error;

      // Don't retry client errors (except 429)
      if (error instanceof ApiError && error.status >= 400 && error.status !== 429) {
        throw error;
      }

      // Don't retry on last attempt
      if (attempt === MAX_RETRIES) {
        break;
      }

      // Wait before retry with exponential backoff
      await sleep(RETRY_DELAY_MS * (attempt + 1));
    }
  }

  throw lastError || new Error('Request failed after retries');
}

// ─── Public API ───────────────────────────────────────────────

export const apiClient = {
  get<T = unknown>(path: string, options?: Omit<ApiOptions, 'method' | 'body'>): Promise<ApiResponse<T>> {
    return request<T>(path, { ...options, method: 'GET' });
  },

  post<T = unknown>(path: string, body?: unknown, options?: Omit<ApiOptions, 'method' | 'body'>): Promise<ApiResponse<T>> {
    return request<T>(path, { ...options, method: 'POST', body });
  },

  put<T = unknown>(path: string, body?: unknown, options?: Omit<ApiOptions, 'method' | 'body'>): Promise<ApiResponse<T>> {
    return request<T>(path, { ...options, method: 'PUT', body });
  },

  patch<T = unknown>(path: string, body?: unknown, options?: Omit<ApiOptions, 'method' | 'body'>): Promise<ApiResponse<T>> {
    return request<T>(path, { ...options, method: 'PATCH', body });
  },

  delete<T = unknown>(path: string, options?: Omit<ApiOptions, 'method' | 'body'>): Promise<ApiResponse<T>> {
    return request<T>(path, { ...options, method: 'DELETE' });
  },
};

export { ApiError };
export default apiClient;
