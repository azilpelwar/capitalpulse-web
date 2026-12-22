/**
 * GET /chart client (M4 #16). Same auth / transport options as streamChat.
 * page 3; matches backend contract.ts.
 */
import { getFreshAuthHeaders } from '@/lib/api/auth';
import { getApiUrl } from '@/lib/api/client';
import { isAbortError } from '@/lib/api/errors';
import type { ChartPayload, GetChartQuery } from '@/features/chat/contract';
import { normalizeChart } from '@/features/chat/charts/normalizeChart';
import { ChatApiError } from '@/services/chat';

export type FetchChartOptions = {
  signal?: AbortSignal;
  getToken?: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
};

function abortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw abortError();
  }
}

type ChartErrorBody = {
  error?: {
    code?: string;
    message?: string;
    resetAt?: string;
  };
  requestId?: string;
};

async function toChatApiError(response: Response): Promise<ChatApiError> {
  let code = 'UNKNOWN';
  let message = response.statusText || 'Chart request failed';
  let resetAt: string | undefined;
  let requestId: string | undefined;

  try {
    const body = (await response.json()) as ChartErrorBody;
    if (typeof body.error?.code === 'string' && body.error.code.length > 0) {
      code = body.error.code;
    }
    if (typeof body.error?.message === 'string' && body.error.message.length > 0) {
      message = body.error.message;
    }
    if (typeof body.error?.resetAt === 'string') {
      resetAt = body.error.resetAt;
    }
    if (typeof body.requestId === 'string') {
      requestId = body.requestId;
    }
  } catch {
    // Non-JSON error body — keep statusText fallback.
  }

  return new ChatApiError(message, {
    status: response.status,
    code,
    resetAt,
    requestId,
  });
}

async function resolveAuthHeaders(
  getToken?: FetchChartOptions['getToken'],
): Promise<Record<string, string>> {
  try {
    if (getToken) {
      const token = await getToken();
      if (!token) {
        throw new ChatApiError('Your session has expired.', {
          status: 401,
          code: 'UNAUTHORIZED',
        });
      }
      return {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };
    }

    return await getFreshAuthHeaders();
  } catch (error: unknown) {
    if (error instanceof ChatApiError) {
      throw error;
    }
    throw new ChatApiError('Your session has expired.', {
      status: 401,
      code: 'UNAUTHORIZED',
    });
  }
}

function buildQueryString(query: GetChartQuery): string {
  const params = new URLSearchParams();
  params.set('kind', query.kind);
  if (query.range !== undefined) {
    params.set('range', query.range);
  }
  if (query.symbol !== undefined) {
    params.set('symbol', query.symbol);
  }
  if (query.groupBy !== undefined) {
    params.set('groupBy', query.groupBy);
  }
  for (const key of ['period', 'from', 'to', 'category', 'merchant', 'tz'] as const) {
    const value = query[key];
    if (value !== undefined) {
      params.set(key, value);
    }
  }
  if (query.months !== undefined) {
    params.set('months', String(query.months));
  }
  return params.toString();
}

/**
 * GET /chart → ChartPayload.
 * No retries, no caching. AbortSignal → AbortError (not ChatApiError).
 */
export async function fetchChart(
  query: GetChartQuery,
  options: FetchChartOptions = {},
): Promise<ChartPayload> {
  const { signal, getToken, fetchImpl = globalThis.fetch } = options;

  throwIfAborted(signal);

  const headers = await resolveAuthHeaders(getToken);
  const url = `${getApiUrl('/chart')}?${buildQueryString(query)}`;

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers,
      signal,
    });
  } catch (error: unknown) {
    if (signal?.aborted || isAbortError(error)) {
      throw abortError();
    }
    throw error;
  }

  if (!response.ok) {
    throw await toChatApiError(response);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ChatApiError('Chart response is not JSON', {
      status: response.status,
      code: 'UNKNOWN',
    });
  }

  const chartValue =
    typeof body === 'object' && body !== null && 'chart' in body
      ? (body as { chart: unknown }).chart
      : undefined;

  // Reject non-plain-object chart payloads (arrays / null / primitives) so
  // useChartView can keep the previous chart and show Retry (#22 follow-up).
  if (
    typeof chartValue !== 'object' ||
    chartValue === null ||
    Array.isArray(chartValue)
  ) {
    throw new ChatApiError('Chart response missing chart', {
      status: response.status,
      code: 'INVALID_RESPONSE',
    });
  }

  try {
    return normalizeChart(chartValue);
  } catch {
    throw new ChatApiError('Chart response is malformed', {
      status: response.status,
      code: 'INVALID_RESPONSE',
    });
  }
}
