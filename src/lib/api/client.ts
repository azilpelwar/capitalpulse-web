/**
 * Shared HTTP client: URL helpers + apiRequest with single 401/403 retry.
 */
import { env } from '@/config/env';
import type { AuthHeaders } from '@/types/api';
import { getAuthHeaders, handleApiError } from '@/lib/api/auth';
import { ApiError, isAbortError, readJson } from '@/lib/api/errors';

export { readJson } from '@/lib/api/errors';

export const API_CONFIG = {
  BASE_URL: env.apiBaseUrl,
  ENDPOINTS: {
    PORTFOLIO: '/portfolio',
  },
};

export const getApiUrl = (endpoint: string): string => {
  if (!API_CONFIG.BASE_URL) {
    throw new Error('REACT_APP_API_BASE_URL environment variable is not set');
  }
  return `${API_CONFIG.BASE_URL}${endpoint}`;
};

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  /** Pre-fetched headers; if omitted, getAuthHeaders() is called. */
  headers?: AuthHeaders;
  fallbackMessage: string;
  /** When true (default), parse JSON error body for message/details. */
  parseErrorBody?: boolean;
  /**
   * Public, token-authenticated endpoints (e.g. the spending widget): send no
   * Clerk `Authorization` header and skip the 401/403 refresh-and-retry, which
   * would otherwise redirect a signed-out kiosk to /login.
   */
  skipAuth?: boolean;
  /** Extra request headers, merged over the auth headers (e.g. `X-Widget-Token`). */
  extraHeaders?: Record<string, string>;
}

function buildUrl(
  path: string,
  query?: ApiRequestOptions['query'],
): string {
  const base = getApiUrl(path);
  if (!query) return base;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined) continue;
    params.append(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * Typed fetch wrapper. Retries **once** on 401/403 via handleApiError + fresh headers.
 * Side-effect vs pre-R1 analytics: unbounded recursive retry (BUG-07) is eliminated.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions,
): Promise<T | undefined> {
  const {
    method = 'GET',
    body,
    query,
    signal,
    fallbackMessage,
    parseErrorBody = true,
    skipAuth = false,
    extraHeaders,
  } = options;

  const execute = async (baseHeaders: Record<string, string>): Promise<T> => {
    const headers = extraHeaders ? { ...baseHeaders, ...extraHeaders } : baseHeaders;
    const response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });

    if (!response.ok) {
      let message = `${fallbackMessage}: ${response.statusText}`;
      let details: ApiError['details'] = null;
      let errorBody: unknown;

      if (parseErrorBody) {
        try {
          const parsed = await readJson<{
            message?: string;
            error?: string;
            details?: ApiError['details'];
          }>(response);
          errorBody = parsed;
          message = parsed.message || parsed.error || message;
          details = parsed.details ?? null;
        } catch {
          // non-JSON body — keep statusText message
        }
      }

      throw new ApiError(message, {
        status: response.status,
        details,
        body: errorBody,
      });
    }

    return readJson<T>(response);
  };

  if (skipAuth) {
    const publicHeaders: Record<string, string> =
      body !== undefined ? { 'Content-Type': 'application/json' } : {};
    return execute(publicHeaders);
  }

  try {
    const headers: AuthHeaders = options.headers ?? (await getAuthHeaders());
    return await execute(headers);
  } catch (error: unknown) {
    if (isAbortError(error)) {
      throw error;
    }
    return await handleApiError(error, async () => {
      const freshHeaders = await getAuthHeaders();
      return execute(freshHeaders);
    });
  }
}
