/**
 * M0: NDJSON stream reader for POST /chat.
 * useChat (M4) will consume this; keep event typing minimal until backend publishes contract.ts.
 */
import type { ChatPageContext } from '@/features/chat/contract';
import { getFreshAuthHeaders } from '@/lib/api/auth';
import { getApiUrl } from '@/lib/api/client';
import { isAbortError } from '@/lib/api/errors';

/** Minimal stream event until backend publishes contract.ts (lands in M4). */
export type ChatStreamEvent = {
  type: string;
  seq: number;
  [key: string]: unknown;
};

export type ChatRequestBody = {
  conversationId?: string;
  message: string;
  displayCurrency?: 'USD' | 'CAD' | 'INR';
  /** Where the question was asked from. An older server ignores it. */
  context?: ChatPageContext;
  /** IANA time zone of this device. An older server ignores it. */
  timezone?: string;
};

export type StreamChatResult = {
  /** True when a `done` event was yielded before the stream ended. */
  receivedDone: boolean;
};

export type StreamChatOptions = {
  signal?: AbortSignal;
  /**
   * Optional token getter (tests / DI). When omitted, uses getFreshAuthHeaders()
   * so a Clerk bearer token is obtained for each request.
   */
  getToken?: () => Promise<string | null>;
  /** Optional fetch implementation (tests / mock mode). Defaults to global fetch. */
  fetchImpl?: typeof fetch;
};

export class ChatApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly resetAt?: string;
  readonly requestId?: string;

  constructor(
    message: string,
    opts: {
      status: number;
      code: string;
      resetAt?: string;
      requestId?: string;
    },
  ) {
    super(message);
    this.name = 'ChatApiError';
    this.status = opts.status;
    this.code = opts.code;
    this.resetAt = opts.resetAt;
    this.requestId = opts.requestId;
  }
}

export class ChatParseError extends Error {
  readonly line: string;

  constructor(message: string, line: string, cause?: unknown) {
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = 'ChatParseError';
    this.line = line;
  }
}

export function isChatApiError(e: unknown): e is ChatApiError {
  return e instanceof ChatApiError;
}

export function isChatParseError(e: unknown): e is ChatParseError {
  return e instanceof ChatParseError;
}

function abortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw abortError();
  }
}

function isChatStreamEvent(value: unknown): value is ChatStreamEvent {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.type === 'string' && typeof record.seq === 'number';
}

function parseNdjsonLine(line: string): ChatStreamEvent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line) as unknown;
  } catch (cause) {
    throw new ChatParseError('Malformed NDJSON line', line, cause);
  }

  if (!isChatStreamEvent(parsed)) {
    throw new ChatParseError('NDJSON line missing type/seq', line);
  }

  return parsed;
}

/**
 * Decode a binary NDJSON ReadableStream into events.
 * Buffers partial lines; flushes a final unterminated line at EOF; skips blanks.
 */
export async function* readNdjson(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<ChatStreamEvent, void, undefined> {
  throwIfAborted(signal);

  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const onAbort = (): void => {
    void reader.cancel().catch(() => {
      /* ignore cancel race */
    });
  };

  signal?.addEventListener('abort', onAbort);

  try {
    while (true) {
      throwIfAborted(signal);

      let readResult: ReadableStreamReadResult<Uint8Array>;
      try {
        readResult = await reader.read();
      } catch (error: unknown) {
        if (signal?.aborted || isAbortError(error)) {
          throw abortError();
        }
        throw error;
      }

      throwIfAborted(signal);

      if (readResult.done) {
        buffer += decoder.decode();
        if (buffer.length > 0) {
          const line = buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer;
          buffer = '';
          if (line.trim() !== '') {
            yield parseNdjsonLine(line);
          }
        }
        return;
      }

      buffer += decoder.decode(readResult.value, { stream: true });

      for (;;) {
        const newlineIndex = buffer.indexOf('\n');
        if (newlineIndex === -1) {
          break;
        }

        let line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        if (line.endsWith('\r')) {
          line = line.slice(0, -1);
        }
        if (line.trim() === '') {
          continue;
        }
        yield parseNdjsonLine(line);
      }
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
    // cancel() releases the lock. releaseLock() after cancel throws.
    try {
      await reader.cancel();
    } catch {
      // Already cancelled (abort listener) or the stream is closed.
    }
  }
}

type ChatErrorBody = {
  error?: {
    code?: string;
    message?: string;
    resetAt?: string;
  };
  requestId?: string;
};

async function toChatApiError(response: Response): Promise<ChatApiError> {
  let code = 'UNKNOWN';
  let message = response.statusText || 'Chat request failed';
  let resetAt: string | undefined;
  let requestId: string | undefined;

  try {
    const body = (await response.json()) as ChatErrorBody;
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
  getToken?: StreamChatOptions['getToken'],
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

/**
 * POST /chat and yield NDJSON events.
 * Returns `{ receivedDone }` so callers can detect a dropped connection.
 * AbortSignal stops reading and throws AbortError (not ChatApiError).
 */
export async function* streamChat(
  body: ChatRequestBody,
  options: StreamChatOptions = {},
): AsyncGenerator<ChatStreamEvent, StreamChatResult, undefined> {
  const { signal, getToken, fetchImpl = globalThis.fetch } = options;

  throwIfAborted(signal);

  const headers = await resolveAuthHeaders(getToken);

  let response: Response;
  try {
    response = await fetchImpl(getApiUrl('/chat'), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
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

  if (!response.body) {
    throw new ChatApiError('Chat response body is empty', {
      status: response.status,
      code: 'EMPTY_BODY',
    });
  }

  let receivedDone = false;

  try {
    for await (const event of readNdjson(response.body, signal)) {
      if (event.type === 'done') {
        receivedDone = true;
      }
      yield event;
    }
  } catch (error: unknown) {
    if (signal?.aborted || isAbortError(error)) {
      throw abortError();
    }
    throw error;
  }

  return { receivedDone };
}
