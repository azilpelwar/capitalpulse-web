/**
 * DEV-only fixture layer for the `/dev/app/...` preview: a `fetch` that answers
 * API calls from invented sample data, so the real pages render with no Clerk
 * session and no backend. Production builds never import this module.
 *
 * To add or change a response, edit `src/dev/fixtures/index.ts`.
 */

/** Fake API origin the preview points the app at. Nothing listens there. */
export const FIXTURE_API_BASE = 'https://api.fixtures.invalid';

export interface FixtureRequest {
  method: string;
  /** Request URL with the API base removed, e.g. https://api.fixtures.invalid/spending/summary?tz=... */
  url: URL;
  /** Path below the API base, e.g. "/spending/summary". */
  path: string;
  /** Values of `:name` segments in the route path. */
  params: Record<string, string>;
  /** Parsed JSON body (undefined when there is none or it is not JSON). */
  body: unknown;
  /** `?scenario=` of the page URL, for alternate data sets ("empty", ...). */
  scenario: string | null;
  /** Raw fetch arguments, for handlers that delegate to another mock fetch. */
  input: RequestInfo | URL;
  init: RequestInit | undefined;
}

/** Return plain data (sent as 200 JSON), or a `Response` for anything else. */
export type FixtureHandler = (request: FixtureRequest) => unknown | Response | Promise<unknown | Response>;

export interface FixtureRoute {
  method: string;
  /** Path below the API base. `:name` matches one segment, a trailing `*` matches the rest. */
  path: string;
  handler: FixtureHandler;
}

const route =
  (method: string) =>
  (path: string, handler: FixtureHandler | object): FixtureRoute => ({
    method,
    path,
    handler: typeof handler === 'function' ? (handler as FixtureHandler) : () => handler,
  });

/** Route builders: `get('/portfolio', data)` or `post('/x', (request) => ...)`. */
export const get = route('GET');
export const post = route('POST');
export const put = route('PUT');
export const patch = route('PATCH');
export const del = route('DELETE');
/** Any method. */
export const any = route('*');

/** JSON response with a status other than 200. */
export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function matchPath(pattern: string, path: string): Record<string, string> | null {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = path.split('/').filter(Boolean);
  const params: Record<string, string> = {};
  for (let i = 0; i < patternParts.length; i += 1) {
    const part = patternParts[i] as string;
    if (part === '*') return params;
    const value = pathParts[i];
    if (value === undefined) return null;
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(value);
    else if (part !== value) return null;
  }
  return patternParts.length === pathParts.length ? params : null;
}

function parseBody(init: RequestInit | undefined): unknown {
  if (typeof init?.body !== 'string') return undefined;
  try {
    return JSON.parse(init.body) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Build a fetch that serves `routes` for URLs under `apiBase` and passes
 * everything else (Vite modules, fonts) to the real fetch. An API path with no
 * fixture answers 404 and logs a warning naming the missing route.
 */
export function createFixtureFetch(
  routes: readonly FixtureRoute[],
  options: { apiBase?: string; passthrough?: typeof fetch; delayMs?: number } = {},
): typeof fetch {
  const apiBase = (options.apiBase ?? FIXTURE_API_BASE).replace(/\/$/, '');
  const passthrough = options.passthrough;
  const delayMs = options.delayMs ?? 0;

  return async (input, init) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!raw.startsWith(apiBase)) {
      if (!passthrough) throw new TypeError(`[fixtures] no passthrough fetch for ${raw}`);
      return passthrough(input, init);
    }
    if (init?.signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');

    const url = new URL(raw.slice(apiBase.length) || '/', FIXTURE_API_BASE);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const scenario =
      typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('scenario');

    for (const candidate of routes) {
      if (candidate.method !== '*' && candidate.method !== method) continue;
      const params = matchPath(candidate.path, url.pathname);
      if (!params) continue;
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
      const result = await candidate.handler({
        method,
        url,
        path: url.pathname,
        params,
        body: parseBody(init),
        scenario,
        // Delegated mocks see the URL without the API base, like the request object does.
        input: url.href,
        init,
      });
      return result instanceof Response ? result : json(result ?? {});
    }

    console.warn(
      `[fixtures] no fixture for ${method} ${url.pathname}. Register one in src/dev/fixtures/index.ts`,
    );
    return json({ message: `No fixture for ${method} ${url.pathname}` }, 404);
  };
}
