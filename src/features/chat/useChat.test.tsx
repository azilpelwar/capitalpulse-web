import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode, Ref } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { useChat, MAX_MESSAGE_LENGTH } from '@/features/chat/useChat';
import { streamErrorUnknown } from '@/features/chat/mocks/events';
import { createMockFetch } from '@/features/chat/mocks/mockFetch';
import { assistantPlainText, type AssistantMessage } from '@/features/chat/chatState';

vi.mock('@/hooks/useDisplayCurrency', () => ({
  useDisplayCurrency: () => ({
    displayCurrency: 'USD',
    convertAmount: (n: number) => n,
  }),
}));

vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/client')>();
  return {
    ...actual,
    getApiUrl: (endpoint: string) => `https://api.example.com${endpoint}`,
  };
});

vi.mock('@/lib/api/auth', () => ({
  getAuthHeaders: async () => ({
    Authorization: 'Bearer test-token',
    'Content-Type': 'application/json',
  }),
  getFreshAuthHeaders: async () => ({
    Authorization: 'Bearer test-token',
    'Content-Type': 'application/json',
  }),
}));

function wrapper({ children }: { children: ReactNode }) {
  return <MemoryRouter>{children}</MemoryRouter>;
}

function lastAssistant(messages: ReturnType<typeof useChat>['messages']): AssistantMessage {
  const assistant = [...messages]
    .reverse()
    .find((message): message is AssistantMessage => message.role === 'assistant');
  if (!assistant) {
    throw new Error('no assistant message');
  }
  return assistant;
}

describe('useChat', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('streams progressively and ends done', async () => {
    const fetchImpl = createMockFetch('text', { chunking: 'lines', delayMs: 5 });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('Show me a summary');
    });

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(false);
    });

    const assistant = lastAssistant(result.current.messages);
    expect(assistant.status).toBe('done');
    expect(assistantPlainText(assistant)).toContain('Portfolio snapshot');
    expect(assistantPlainText(assistant)).toContain('ACME');
  });

  it('produces the same final text for burst and split chunking', async () => {
    const burst = createMockFetch('text', { chunking: 'burst' });
    const split = createMockFetch('text', { chunking: 'split' });

    const burstHook = renderHook(() => useChat({ fetchImpl: burst }), { wrapper });
    await act(async () => {
      await burstHook.result.current.sendMessage('burst');
    });
    await waitFor(() => expect(burstHook.result.current.isStreaming).toBe(false));

    const splitHook = renderHook(() => useChat({ fetchImpl: split }), { wrapper });
    await act(async () => {
      await splitHook.result.current.sendMessage('split');
    });
    await waitFor(() => expect(splitHook.result.current.isStreaming).toBe(false));

    expect(assistantPlainText(lastAssistant(burstHook.result.current.messages))).toBe(
      assistantPlainText(lastAssistant(splitHook.result.current.messages)),
    );
  });

  it('sends message + displayCurrency and no portfolio fields; second turn sends conversationId', async () => {
    const bodies: unknown[] = [];
    const inner = createMockFetch('text', { chunking: 'burst' });
    const fetchImpl: typeof fetch = async (input, init) => {
      bodies.push(JSON.parse(String(init?.body ?? '{}')));
      return inner(input, init);
    };

    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('first');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    await act(async () => {
      await result.current.sendMessage('second');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    expect(bodies[0]).toEqual({
      message: 'first',
      displayCurrency: 'USD',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    expect(bodies[0]).not.toHaveProperty('portfolioData');
    expect(bodies[0]).not.toHaveProperty('holdings');
    expect(bodies[1]).toEqual({
      message: 'second',
      displayCurrency: 'USD',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      conversationId: 'conv-mock-0001',
    });
  });

  it('sends what the user has open with the question and keeps it on that question', async () => {
    const bodies: Record<string, unknown>[] = [];
    const inner = createMockFetch('text', { chunking: 'burst' });
    const fetchImpl: typeof fetch = async (input, init) => {
      bodies.push(JSON.parse(String(init?.body ?? '{}')));
      return inner(input, init);
    };
    let open: { page: 'spending' | 'holdings'; items: { label: string; value: string }[] } | undefined = {
      page: 'spending',
      items: [{ label: 'Category', value: 'Groceries' }],
    };

    const { result } = renderHook(() => useChat({ fetchImpl, getContext: () => open }), { wrapper });
    await act(async () => {
      await result.current.sendMessage('first');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));
    // The user moved to another page, then turned the context off.
    open = { page: 'holdings', items: [] };
    await act(async () => {
      await result.current.sendMessage('second');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));
    open = undefined;
    await act(async () => {
      await result.current.sendMessage('third');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    expect(bodies[0]?.context).toEqual({ page: 'spending', items: [{ label: 'Category', value: 'Groceries' }] });
    expect(bodies[1]?.context).toEqual({ page: 'holdings', items: [] });
    expect(bodies[2]).not.toHaveProperty('context');
    const asked = result.current.messages.filter((message) => message.role === 'user');
    expect(asked.map((message) => message.context?.page)).toEqual(['spending', 'holdings', undefined]);
  });

  it('sets pendingConversation once when meta seq 0 starts a conversation', async () => {
    const fetchImpl = createMockFetch('text', { chunking: 'burst' });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('How has my money grown this month?');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    const pending = result.current.pendingConversation;
    expect(pending).toEqual({
      id: 'conv-mock-0001',
      title: 'How has my money grown this month?',
    });

    await act(async () => {
      await result.current.sendMessage('Show this in CAD');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    expect(result.current.pendingConversation).toBe(pending);
    expect(result.current.activeConversationId).toBe('conv-mock-0001');
  });

  it('Stop mid-stream keeps partial text and shows Stopped without error', async () => {
    const fetchImpl = createMockFetch('text', { chunking: 'lines', delayMs: 30 });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    let sendPromise: Promise<void>;
    act(() => {
      sendPromise = result.current.sendMessage('stop me');
    });

    await waitFor(() => {
      expect(result.current.isStreaming).toBe(true);
    });

    // Wait until some text has arrived
    await waitFor(() => {
      const assistant = lastAssistant(result.current.messages);
      expect(assistantPlainText(assistant).length).toBeGreaterThan(0);
    });

    const textAtStop = assistantPlainText(lastAssistant(result.current.messages));

    act(() => {
      result.current.stop();
    });

    await act(async () => {
      await sendPromise!;
    });

    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    const assistant = lastAssistant(result.current.messages);
    expect(assistant.status).toBe('stopped');
    expect(assistant.notice).toBe('Stopped');
    expect(assistant.stopReason).toBeUndefined();
    const stoppedText = assistantPlainText(assistant);
    // One chunk may already be in flight when Stop runs. The turn must not finish.
    expect(stoppedText.startsWith(textAtStop)).toBe(true);
    expect(stoppedText).not.toContain('illustrative only');
    expect(result.current.notice).toBeNull();
  });

  it('two rapid sendMessage calls start only one stream', async () => {
    const bodies: unknown[] = [];
    const inner = createMockFetch('text', { chunking: 'lines', delayMs: 15 });
    const fetchImpl: typeof fetch = async (input, init) => {
      bodies.push(JSON.parse(String(init?.body ?? '{}')));
      return inner(input, init);
    };

    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      const first = result.current.sendMessage('one');
      const second = result.current.sendMessage('two');
      await Promise.all([first, second]);
    });

    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ message: 'one' });

    const assistants = result.current.messages.filter(
      (message): message is AssistantMessage => message.role === 'assistant',
    );
    // welcome + one streamed reply — none stuck in streaming
    expect(assistants.every((message) => message.status !== 'streaming')).toBe(true);
    expect(assistants.filter((message) => message.status === 'done').length).toBeGreaterThanOrEqual(2);
  });

  it('aborted turn cleanup cannot clear a newer turn', async () => {
    let releaseFirstRead: (() => void) | null = null;
    let firstSignal: AbortSignal | undefined;
    const bodies: string[] = [];

    const fetchImpl: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { message: string };
      bodies.push(body.message);
      const signal = init?.signal ?? undefined;

      if (bodies.length === 1) {
        firstSignal = signal;
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            const encoder = new TextEncoder();
            controller.enqueue(
              encoder.encode(
                '{"type":"meta","seq":0,"conversationId":"c-old","messageId":"m-old","model":"mock"}\n',
              ),
            );
            controller.enqueue(
              encoder.encode('{"type":"text_delta","seq":1,"text":"old partial"}\n'),
            );
            // Hang until the test releases after turn 2 has started.
            void new Promise<void>((resolve) => {
              releaseFirstRead = resolve;
            }).then(() => {
              if (signal?.aborted) {
                controller.error(new DOMException('The operation was aborted.', 'AbortError'));
                return;
              }
              controller.close();
            });
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'application/x-ndjson' },
        });
      }

      // Slow progressive stream so turn 2 is still in-flight when turn 1 cleans up.
      return createMockFetch('text', { chunking: 'lines', delayMs: 40 })(
        _input,
        init,
      );
    };

    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    let firstSend!: Promise<void>;
    act(() => {
      firstSend = result.current.sendMessage('turn-one');
    });

    await waitFor(() => {
      expect(assistantPlainText(lastAssistant(result.current.messages))).toContain('old partial');
    });
    expect(result.current.isStreaming).toBe(true);

    // Same tick: stop frees the in-flight guard and turn 2 replaces abortRef
    // before turn 1's catch/finally run — late cleanup must not clear turn 2.
    let secondSend!: Promise<void>;
    act(() => {
      result.current.stop();
      secondSend = result.current.sendMessage('turn-two');
    });

    await waitFor(() => {
      expect(bodies).toContain('turn-two');
      expect(result.current.isStreaming).toBe(true);
    });

    // Finish turn 1's hung body (abort already signaled).
    act(() => {
      releaseFirstRead?.();
    });
    await act(async () => {
      await firstSend;
    });

    // Turn 1's finally must not have cleared the newer run.
    expect(result.current.isStreaming).toBe(true);
    const midAssistants = result.current.messages.filter(
      (message): message is AssistantMessage =>
        message.role === 'assistant' && message.id !== 'welcome',
    );
    expect(midAssistants[0]?.status).toBe('stopped');
    expect(midAssistants[1]?.status).toBe('streaming');

    await act(async () => {
      await secondSend;
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    const assistants = result.current.messages.filter(
      (message): message is AssistantMessage =>
        message.role === 'assistant' && message.id !== 'welcome',
    );
    expect(assistants).toHaveLength(2);
    expect(assistants[0]?.status).toBe('stopped');
    expect(assistantPlainText(assistants[0]!)).toContain('old partial');
    expect(assistants[1]?.status).toBe('done');
    expect(assistantPlainText(assistants[1]!)).toContain('Portfolio snapshot');
    expect(firstSignal?.aborted).toBe(true);
    expect(bodies).toEqual(['turn-one', 'turn-two']);
  });

  it('connectionDrop shows Connection lost and Retry resends the same message', async () => {
    const bodies: unknown[] = [];
    const inner = createMockFetch('connectionDrop', { chunking: 'burst' });
    const fetchImpl: typeof fetch = async (input, init) => {
      bodies.push(JSON.parse(String(init?.body ?? '{}')));
      return inner(input, init);
    };

    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('will drop');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    const assistant = lastAssistant(result.current.messages);
    expect(assistant.status).toBe('connection_lost');
    expect(assistantPlainText(assistant)).toContain('Partial answer');
    expect(result.current.notice?.action).toBe('retry');

    const userCountBefore = result.current.messages.filter((m) => m.role === 'user').length;

    await act(async () => {
      await result.current.retry(assistant.id);
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    const userCountAfter = result.current.messages.filter((m) => m.role === 'user').length;
    expect(userCountAfter).toBe(userCountBefore);
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toMatchObject({ message: 'will drop' });
    expect(bodies[1]).toMatchObject({ message: 'will drop' });
  });

  it('streamError shows its message', async () => {
    const fetchImpl = createMockFetch('streamError:MODEL_ERROR', {
      chunking: 'burst',
    });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('err');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    const assistant = lastAssistant(result.current.messages);
    expect(assistant.status).toBe('error');
    expect(assistant.notice).toContain('model failed');
  });

  it('unknown stream error code keeps the stream and shows the generic notice', async () => {
    const fetchImpl = createMockFetch(streamErrorUnknown('FUTURE_ERROR_CODE'), {
      chunking: 'burst',
    });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('future-err');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    const assistant = lastAssistant(result.current.messages);
    expect(assistant.status).toBe('error');
    expect(assistant.streamError?.code).toBe('FUTURE_ERROR_CODE');
    expect(assistantPlainText(assistant)).toContain('I started looking into that');
    expect(assistant.notice).toBe('Something went wrong. Try again.');
  });

  it('unknown pre-stream error code with 5xx shows the generic retry notice', async () => {
    const fetchImpl = createMockFetch({
      kind: 'error',
      status: 502,
      code: 'FUTURE_GATEWAY_CODE',
      message: 'Brand new failure',
    });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('future-5xx');
    });

    expect(result.current.notice).toEqual({
      text: 'Something went wrong. Try again.',
      action: 'retry',
    });
    expect(lastAssistant(result.current.messages).status).toBe('connection_lost');
  });

  it('maxTokens and contentFiltered show only streamed text', async () => {
    for (const scenario of ['maxTokens', 'contentFiltered'] as const) {
      const fetchImpl = createMockFetch(scenario, { chunking: 'burst' });
      const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

      await act(async () => {
        await result.current.sendMessage(scenario);
      });
      await waitFor(() => expect(result.current.isStreaming).toBe(false));

      const assistant = lastAssistant(result.current.messages);
      expect(assistant.status).toBe('done');
      expect(assistant.streamError).toBeUndefined();
      if (scenario === 'maxTokens') {
        expect(assistantPlainText(assistant)).toContain('Answer was cut short');
      } else {
        expect(assistantPlainText(assistant)).toContain("can't help with that one");
      }
    }
  });

  it('429 shows the reset time', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-20T15:00:00.000Z'));

    const fetchImpl = createMockFetch(
      {
        kind: 'error',
        status: 429,
        code: 'USAGE_LIMIT',
        resetAt: '2026-10-20T20:00:00.000Z',
      },
      {},
    );
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('limit');
    });

    expect(result.current.notice?.text).toContain("You've reached your chat limit");
    expect(result.current.notice?.action).toBe('none');
    // Local time formatting — at least includes a time-ish fragment
    expect(result.current.notice?.text).toMatch(/\d/);

    vi.useRealTimers();
  });

  it('503 shows Assistant paused for today', async () => {
    const fetchImpl = createMockFetch({
      kind: 'error',
      status: 503,
      code: 'CHAT_DISABLED',
    });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('paused');
    });

    expect(result.current.notice?.text).toBe('Assistant paused for today');
  });

  it('401 shows sign-in prompt', async () => {
    const fetchImpl = createMockFetch({
      kind: 'error',
      status: 401,
      code: 'UNAUTHORIZED',
    });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('auth');
    });

    expect(result.current.notice?.action).toBe('sign_in');
    expect(result.current.notice?.text).toContain('session has expired');
  });

  it('sending with no token shows sign-in and does not fetch', async () => {
    const fetchImpl = vi.fn();
    const { result } = renderHook(
      () => useChat({ fetchImpl, getToken: async () => null }),
      { wrapper },
    );

    await act(async () => {
      await result.current.sendMessage('hello');
    });

    expect(result.current.notice?.action).toBe('sign_in');
    expect(result.current.notice?.text).toContain('session has expired');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('401 with no JSON envelope shows sign-in', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response('Unauthorized', {
          status: 401,
          statusText: 'Unauthorized',
        }),
    );
    const { result } = renderHook(
      () => useChat({ fetchImpl, getToken: async () => 'tok' }),
      { wrapper },
    );

    await act(async () => {
      await result.current.sendMessage('auth');
    });

    expect(result.current.notice?.action).toBe('sign_in');
    expect(result.current.notice?.text).toContain('session has expired');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('404 CONVERSATION_NOT_FOUND clears conversationId for the next send', async () => {
    const bodies: unknown[] = [];
    let call = 0;
    const ok = createMockFetch('text', { chunking: 'burst' });
    const missing = createMockFetch({
      kind: 'error',
      status: 404,
      code: 'CONVERSATION_NOT_FOUND',
    });

    const fetchImpl: typeof fetch = async (input, init) => {
      call += 1;
      bodies.push(JSON.parse(String(init?.body ?? '{}')));
      if (call === 1) return ok(input, init);
      if (call === 2) return missing(input, init);
      return ok(input, init);
    };

    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('one');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    await act(async () => {
      await result.current.sendMessage('two');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));
    expect(result.current.notice?.clearConversationId).toBe(true);

    await act(async () => {
      await result.current.sendMessage('three');
    });
    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    expect(bodies[1]).toMatchObject({
      message: 'two',
      conversationId: 'conv-mock-0001',
    });
    expect(bodies[2]).toEqual({
      message: 'three',
      displayCurrency: 'USD',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    expect(bodies[2]).not.toHaveProperty('conversationId');
  });

  it('network failure offers Retry', async () => {
    const fetchImpl = createMockFetch({ kind: 'network' });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('net');
    });

    expect(result.current.notice?.action).toBe('retry');
    expect(result.current.notice?.text).toBe('Connection lost');
    expect(lastAssistant(result.current.messages).status).toBe('connection_lost');
  });

  it('does not send empty, whitespace, or overlong messages', async () => {
    const fetchImpl = vi.fn(
      createMockFetch('text', { chunking: 'burst' }),
    ) as unknown as typeof fetch;
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    await act(async () => {
      await result.current.sendMessage('   ');
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.current.inputError).toBeTruthy();

    act(() => {
      result.current.setInputMessage('x'.repeat(MAX_MESSAGE_LENGTH + 1));
    });
    await act(async () => {
      await result.current.sendMessage();
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.current.inputError).toMatch(/4000/);
  });

  it('scrolls the message list with scrollTo and does not use scrollIntoView', async () => {
    const scrollTo = vi.fn();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    const fetchImpl = createMockFetch('text', { chunking: 'burst' });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    const scroller = document.createElement('div');
    scroller.scrollTo = scrollTo;
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 480 });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 400 });
    Object.defineProperty(scroller, 'scrollTop', { configurable: true, value: 80 });
    act(() => {
      result.current.messageListRef(scroller);
    });

    await act(async () => {
      await result.current.sendMessage('hello');
    });

    expect(scrollTo).toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(
      scrollTo.mock.calls.some(
        (call) => call[0]?.top === 480 && call[0]?.behavior === 'auto',
      ),
    ).toBe(true);
  });

  it('keeps following when one update jumps farther than the near-bottom threshold', async () => {
    const scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();

    const fetchImpl = createMockFetch('text', { chunking: 'burst' });
    const { result } = renderHook(() => useChat({ fetchImpl }), { wrapper });

    const scroller = document.createElement('div');
    scroller.scrollTo = scrollTo;
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 4000 });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 400 });
    Object.defineProperty(scroller, 'scrollTop', { configurable: true, value: 0 });
    act(() => {
      result.current.messageListRef(scroller);
    });

    await act(async () => {
      await result.current.sendMessage('How has my money grown this month?');
    });

    expect(
      scrollTo.mock.calls.some(
        (call) => call[0]?.top === 4000 && call[0]?.behavior === 'auto',
      ),
    ).toBe(true);
  });
});

type ResizeCallback = ResizeObserverCallback;

function installResizeObserver(): { fire: () => void } {
  const callbacks: ResizeCallback[] = [];
  class MockResizeObserver {
    constructor(callback: ResizeCallback) {
      callbacks.push(callback);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', MockResizeObserver);
  return {
    fire() {
      for (const callback of callbacks) {
        callback([], {} as ResizeObserver);
      }
    },
  };
}

function bindScroller(element: HTMLElement) {
  let scrollHeight = 1000;
  let scrollTop = 600;
  const clientHeight = 400;
  Object.defineProperty(element, 'scrollHeight', {
    configurable: true,
    get: () => scrollHeight,
  });
  Object.defineProperty(element, 'clientHeight', {
    configurable: true,
    get: () => clientHeight,
  });
  Object.defineProperty(element, 'scrollTop', {
    configurable: true,
    get: () => scrollTop,
    set: (value: number) => {
      scrollTop = value;
    },
  });
  element.scrollTo = ((options?: ScrollToOptions) => {
    if (options && typeof options.top === 'number') {
      scrollTop = options.top;
    }
  }) as HTMLElement['scrollTo'];
  return {
    get scrollTop() {
      return scrollTop;
    },
    setScrollHeight(value: number) {
      scrollHeight = value;
    },
    setScrollTop(value: number) {
      scrollTop = value;
    },
  };
}

function ScrollProbeView({
  messageListRef,
  messageContentRef,
}: {
  messageListRef: Ref<HTMLDivElement>;
  messageContentRef: Ref<HTMLDivElement>;
}) {
  return (
    <div ref={messageListRef} data-testid="scroller">
      <div ref={messageContentRef} />
    </div>
  );
}

function ScrollProbe({ shown = true }: { shown?: boolean }) {
  const chat = useChat();
  if (!shown) return null;
  return (
    <ScrollProbeView
      messageListRef={chat.messageListRef}
      messageContentRef={chat.messageContentRef}
    />
  );
}

describe('useChat stick-to-bottom', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps following after the content shrinks and then grows', () => {
    const resize = installResizeObserver();
    render(<ScrollProbe />, { wrapper });
    const scroller = screen.getByTestId('scroller');
    const geometry = bindScroller(scroller);
    scroller.dispatchEvent(new Event('scroll'));

    geometry.setScrollHeight(800);
    geometry.setScrollTop(400);
    scroller.dispatchEvent(new Event('scroll'));

    geometry.setScrollHeight(1600);
    act(() => {
      resize.fire();
    });

    expect(geometry.scrollTop).toBe(1600);
  });

  it('stays put after a wheel-up while later growth arrives', () => {
    const resize = installResizeObserver();
    render(<ScrollProbe />, { wrapper });
    const scroller = screen.getByTestId('scroller');
    const geometry = bindScroller(scroller);

    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -200 }));
    geometry.setScrollTop(0);
    scroller.dispatchEvent(new Event('scroll'));

    geometry.setScrollHeight(1800);
    act(() => {
      resize.fire();
    });

    expect(geometry.scrollTop).toBe(0);
  });

  it('stays put after a small scroll up that is still near the end', () => {
    const resize = installResizeObserver();
    render(<ScrollProbe />, { wrapper });
    const scroller = screen.getByTestId('scroller');
    const geometry = bindScroller(scroller);
    scroller.dispatchEvent(new Event('scroll'));

    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -15 }));
    geometry.setScrollTop(585);
    scroller.dispatchEvent(new Event('scroll'));

    geometry.setScrollHeight(1200);
    act(() => {
      resize.fire();
    });

    expect(geometry.scrollTop).toBe(585);
  });

  it('stays put after a scroll up with no wheel or touch (scrollbar, keyboard)', () => {
    const resize = installResizeObserver();
    render(<ScrollProbe />, { wrapper });
    const scroller = screen.getByTestId('scroller');
    const geometry = bindScroller(scroller);
    scroller.dispatchEvent(new Event('scroll'));

    geometry.setScrollTop(300);
    scroller.dispatchEvent(new Event('scroll'));
    geometry.setScrollHeight(1200);
    act(() => {
      resize.fire();
    });

    expect(geometry.scrollTop).toBe(300);
  });

  it('listens to a list that appears after the chat started (the Ask AI drawer)', () => {
    const resize = installResizeObserver();
    const { rerender } = render(<ScrollProbe shown={false} />, { wrapper });
    rerender(<ScrollProbe />);
    const scroller = screen.getByTestId('scroller');
    const geometry = bindScroller(scroller);
    scroller.dispatchEvent(new Event('scroll'));

    geometry.setScrollHeight(1500);
    act(() => {
      resize.fire();
    });
    expect(geometry.scrollTop).toBe(1500);

    geometry.setScrollTop(1100);
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -200 }));
    geometry.setScrollTop(500);
    scroller.dispatchEvent(new Event('scroll'));
    geometry.setScrollHeight(1800);
    act(() => {
      resize.fire();
    });
    expect(geometry.scrollTop).toBe(500);
  });

  it('follows again after the user scrolls back to the bottom', () => {
    const resize = installResizeObserver();
    render(<ScrollProbe />, { wrapper });
    const scroller = screen.getByTestId('scroller');
    const geometry = bindScroller(scroller);

    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -200 }));
    geometry.setScrollTop(0);
    scroller.dispatchEvent(new Event('scroll'));

    geometry.setScrollTop(600);
    scroller.dispatchEvent(new Event('scroll'));

    geometry.setScrollHeight(1600);
    act(() => {
      resize.fire();
    });

    expect(geometry.scrollTop).toBe(1600);
  });
});
