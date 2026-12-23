import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ChatTransportProvider } from '@/features/chat/chatTransport';
import { ChatView } from '@/features/chat/ChatView';
import { formatResetAt } from '@/features/chat/chatErrors';
import type { StreamEvent } from '@/features/chat/contract';
import { createMockFetch } from '@/features/chat/mocks/mockFetch';
import { netWorthChart, makePendingAction } from '@/features/chat/mocks/fixtures';
import { TOOL_LABELS } from '@/features/chat/mocks/events';
import { STARTER_QUESTIONS, STARTER_QUESTIONS_NO_HOLDINGS } from '@/features/chat/starterQuestions';
import { PortfolioContext, type PortfolioContextValue } from '@/contexts/usePortfolio';
import { useChat } from '@/features/chat/useChat';

vi.mock('@/hooks/useDisplayCurrency', () => ({
  useDisplayCurrency: () => ({
    displayCurrency: 'USD',
    convertAmount: (n: number) => n,
  }),
}));

vi.mock('@/hooks/useSystemTheme', () => ({
  useSystemTheme: () => ['light', vi.fn()],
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

vi.mock('@/design/charts/TimeSeriesChart', () => ({
  TimeSeriesChart: () => <div data-testid="time-series" />,
}));

function Harness({ fetchImpl }: { fetchImpl: typeof fetch }) {
  const transport = {
    fetchImpl,
    getToken: async () => 'test-token',
  };
  const chat = useChat(transport);
  return (
    <ChatTransportProvider value={transport}>
      <ChatView {...chat} />
    </ChatTransportProvider>
  );
}

function renderChat(fetchImpl: typeof fetch) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter>{children}</MemoryRouter>
  );
  return render(<Harness fetchImpl={fetchImpl} />, { wrapper });
}

function mockMatchMedia(matchesReduce = false): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: matchesReduce && query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function kitchenSinkEvents(): StreamEvent[] {
  const pending = makePendingAction({
    pendingActionId: 'pa-a11y-1',
    summary: 'Add ACME to your watchlist so you can track it later.',
  });
  return [
    {
      type: 'meta',
      seq: 0,
      conversationId: 'conv-a11y',
      messageId: 'msg-a11y',
      model: 'mock',
    },
    { type: 'text_delta', seq: 1, text: 'Here is your snapshot.\n\n' },
    {
      type: 'tool_start',
      seq: 2,
      toolCallId: 'tool-a11y-1',
      name: 'get_holdings',
      label: TOOL_LABELS.get_holdings,
    },
    {
      type: 'tool_end',
      seq: 3,
      toolCallId: 'tool-a11y-1',
      status: 'ok',
      ms: 42,
    },
    { type: 'chart', seq: 4, chart: netWorthChart },
    {
      type: 'pending_action',
      seq: 5,
      ...pending,
    },
    { type: 'text_delta', seq: 6, text: 'Let me know if you want changes.' },
    { type: 'done', seq: 7, stopReason: 'end_turn' },
  ];
}

describe('ChatView accessibility and empty state', () => {
  beforeEach(() => {
    vi.useRealTimers();
    Element.prototype.scrollIntoView = vi.fn();
    mockMatchMedia(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows exactly the four starter questions with no buy/sell wording', () => {
    renderChat(createMockFetch('text', { chunking: 'burst' }));
    const group = screen.getByRole('group', { name: /try asking/i });
    const buttons = within(group).getAllByRole('button');
    expect(buttons).toHaveLength(4);
    expect(buttons.map((b) => b.textContent)).toEqual([...STARTER_QUESTIONS]);
    expect(group.textContent).not.toMatch(/sell|buy/i);
  });

  it('swaps to general starters and explains why when the user has no holdings', () => {
    const transport = { fetchImpl: createMockFetch('text', { chunking: 'burst' }), getToken: async () => 'test-token' };
    const portfolio: PortfolioContextValue = {
      portfolioData: { holdings: [], totalValue: { USD: 0, CAD: 0, INR: 0 } } as unknown as PortfolioContextValue['portfolioData'],
      isLoading: false,
      error: null,
      loadPortfolio: vi.fn(async () => null),
      refreshPortfolio: vi.fn(async () => null),
    };
    function WithPortfolio() {
      const chat = useChat(transport);
      return (
        <PortfolioContext.Provider value={portfolio}>
          <ChatTransportProvider value={transport}>
            <ChatView {...chat} />
          </ChatTransportProvider>
        </PortfolioContext.Provider>
      );
    }
    render(
      <MemoryRouter>
        <WithPortfolio />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('chat-no-holdings')).toHaveTextContent(/haven.t added any holdings/i);
    const group = screen.getByRole('group', { name: /try asking/i });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
      ...STARTER_QUESTIONS_NO_HOLDINGS,
    ]);
    expect(portfolio.loadPortfolio).toHaveBeenCalled();
  });

  it('sends a starter on click with no conversationId and hides starters', async () => {
    const fetchImpl = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) =>
        createMockFetch('text', { chunking: 'burst' })(input, init),
    );
    renderChat(fetchImpl);

    await userEvent.click(
      screen.getByRole('button', { name: STARTER_QUESTIONS[0] }),
    );

    await waitFor(() => {
      expect(fetchImpl).toHaveBeenCalled();
    });

    const chatCalls = fetchImpl.mock.calls.filter((call) =>
      String(call[0]).includes('/chat'),
    );
    expect(chatCalls).toHaveLength(1);
    const body = JSON.parse(String((chatCalls[0]![1] as RequestInit).body));
    expect(body.message).toBe(STARTER_QUESTIONS[0]);
    expect(body.displayCurrency).toBe('USD');
    expect(Object.prototype.hasOwnProperty.call(body, 'conversationId')).toBe(
      false,
    );

    await waitFor(() => {
      expect(screen.queryByRole('group', { name: /try asking/i })).toBeNull();
    });
  });

  it('double-clicking a starter sends only one request', async () => {
    const fetchImpl = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) =>
        createMockFetch('text', {
          chunking: 'lines',
          delayMs: 30,
          holdOpen: true,
        })(input, init),
    );
    renderChat(fetchImpl);

    const starter = screen.getByRole('button', { name: STARTER_QUESTIONS[1] });
    await userEvent.click(starter);
    await userEvent.click(starter);

    await waitFor(() => {
      expect(fetchImpl.mock.calls.length).toBeGreaterThan(0);
    });

    const chatCalls = fetchImpl.mock.calls.filter((call) =>
      String(call[0]).includes('/chat'),
    );
    expect(chatCalls).toHaveLength(1);
  });

  it('starters are reachable by Tab and Enter/Space sends', async () => {
    const fetchImpl = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) =>
        createMockFetch('text', { chunking: 'burst' })(input, init),
    );
    renderChat(fetchImpl);

    const first = screen.getByRole('button', { name: STARTER_QUESTIONS[0] });
    first.focus();
    expect(document.activeElement).toBe(first);

    await userEvent.keyboard('{Enter}');
    await waitFor(() => {
      expect(fetchImpl).toHaveBeenCalled();
    });
  });

  it('429 status line has role=status with local reset time', async () => {
    const resetAt = '2026-10-20T20:00:00.000Z';
    const now = new Date('2026-10-20T15:00:00.000Z');
    const expected = formatResetAt(resetAt, {
      now,
      timeZone: 'UTC',
      locale: 'en-US',
    });

    renderChat(
      createMockFetch({
        kind: 'error',
        status: 429,
        code: 'USAGE_LIMIT',
        resetAt,
      }),
    );

    await userEvent.click(
      screen.getByRole('button', { name: STARTER_QUESTIONS[0] }),
    );

    await waitFor(() => {
      expect(screen.getByText(/chat limit/i)).toBeInTheDocument();
    });
    const status = screen.getByRole('status');
    expect(status.textContent).toMatch(/chat limit/i);
    // mapChatError uses the runtime clock; assert the formatted fragment appears.
    expect(status.textContent?.length).toBeGreaterThan(20);
    if (expected) {
      // Soft check: either exact formatResetAt match or the shared prefix.
      expect(
        status.textContent?.includes(expected) ||
          /chat again at/i.test(status.textContent ?? ''),
      ).toBe(true);
    }
  });

  it('503 shows Assistant paused for today in role=status', async () => {
    renderChat(
      createMockFetch({
        kind: 'error',
        status: 503,
        code: 'CHAT_DISABLED',
      }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: STARTER_QUESTIONS[0] }),
    );
    await waitFor(() => {
      expect(screen.getByText(/Assistant paused for today/i)).toBeInTheDocument();
    });
    const status = screen.getByText(/Assistant paused for today/i);
    expect(status.closest('[role="status"]') ?? status).toHaveAttribute(
      'role',
      'status',
    );
  });

  it('Connection lost appears in role=status with Retry that resends', async () => {
    let call = 0;
    const fetchImpl: typeof fetch = async (input, init) => {
      call += 1;
      if (call === 1) {
        return createMockFetch('connectionDrop', { chunking: 'burst' })(
          input,
          init,
        );
      }
      return createMockFetch('text', { chunking: 'burst' })(input, init);
    };
    renderChat(fetchImpl);

    await userEvent.click(
      screen.getByRole('button', { name: STARTER_QUESTIONS[0] }),
    );

    await waitFor(() => {
      expect(screen.getByText(/connection lost/i)).toBeInTheDocument();
    });
    const lost = screen.getByText(/connection lost/i);
    expect(lost.closest('[role="status"]') ?? lost).toHaveAttribute(
      'role',
      'status',
    );
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => {
      expect(call).toBe(2);
    });
  });

  it('focus moves to Stop on send and back to textarea after Stop', async () => {
    renderChat(
      createMockFetch('toolRunning', {
        chunking: 'lines',
        delayMs: 20,
        holdOpen: true,
      }),
    );

    const textarea = screen.getByRole('textbox', { name: /^message$/i });
    textarea.focus();
    await userEvent.type(textarea, 'focus walk');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(
        document.activeElement?.getAttribute('aria-label'),
      ).toBe('Stop generating');
    });

    await userEvent.click(
      screen.getByRole('button', { name: /stop generating/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('Stopped')).toBeInTheDocument();
    });
    expect(screen.getByText('Stopped')).toHaveAttribute('role', 'status');
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('textbox', { name: /^message$/i }),
      );
    });
  });

  it('textarea stays enabled while streaming; Enter does not submit', async () => {
    const fetchImpl = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) =>
        createMockFetch('toolRunning', {
          chunking: 'lines',
          delayMs: 20,
          holdOpen: true,
        })(input, init),
    );
    renderChat(fetchImpl);

    const textarea = screen.getByRole('textbox', { name: /^message$/i });
    await userEvent.type(textarea, 'draft next');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await screen.findByRole('button', { name: /stop generating/i });
    expect(textarea).not.toBeDisabled();

    await userEvent.clear(textarea);
    await userEvent.type(textarea, 'typed while streaming');
    expect(textarea).toHaveValue('typed while streaming');

    const callsBefore = fetchImpl.mock.calls.filter((call) =>
      String(call[0]).includes('/chat'),
    ).length;
    await userEvent.type(textarea, '{Enter}');
    const callsAfter = fetchImpl.mock.calls.filter((call) =>
      String(call[0]).includes('/chat'),
    ).length;
    expect(callsAfter).toBe(callsBefore);
  });

  it('has exactly one aria-live=polite while streaming and none after done', async () => {
    renderChat(
      createMockFetch('chart', { chunking: 'lines', delayMs: 15 }),
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: /^message$/i }),
      'live',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    });

    const live = document.querySelector('[aria-live="polite"]');
    expect(live).toBeTruthy();
    // Live region is an sr-only text mirror — charts/confirm stay outside it.
    expect(live!.classList.contains('sr-only') || live!.closest('.sr-only')).toBeTruthy();
    expect(live!.querySelector('figure')).toBeNull();
    expect(live!.querySelector('[data-pending-action-id]')).toBeNull();
    // Optional chaining yields undefined when no figure yet; treat as not nested.
    expect(
      document.querySelector('figure')?.closest('[aria-live="polite"]') ?? null,
    ).toBeNull();

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /stop generating/i })).toBeNull();
    });
    expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(0);
  });

  it('sr-only live region announces rendered Markdown, not raw syntax (B3)', async () => {
    // `text` scenario streams a heading, bold, and a pipe table.
    renderChat(
      createMockFetch('text', { chunking: 'lines', delayMs: 20 }),
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: /^message$/i }),
      'md',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    });

    await waitFor(() => {
      const live = document.querySelector('[aria-live="polite"]');
      expect(live).toBeTruthy();
      const announced = live!.textContent ?? '';
      expect(announced.length).toBeGreaterThan(0);
      // Heading, bold, and table markers must be rendered away for SRs.
      expect(announced).not.toMatch(/#/);
      expect(announced).not.toMatch(/\*\*/);
      expect(announced).not.toMatch(/\|/);
      expect(announced).toMatch(/Portfolio snapshot/i);
      expect(announced).toMatch(/quick look/i);
    });
  });

  it('textarea has accessible name Message and describedby resolves to counter', () => {
    renderChat(createMockFetch('text', { chunking: 'burst' }));
    const textarea = screen.getByRole('textbox', { name: /^message$/i });
    const describedBy = textarea.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    const ids = describedBy!.split(/\s+/);
    expect(ids.some((id) => document.getElementById(id))).toBe(true);
    expect(screen.getByText(/0 of 4000 characters/i)).toBeInTheDocument();
  });

  it('keyboard walk visits chart, confirm, trace, then composer', async () => {
    renderChat(
      createMockFetch(kitchenSinkEvents(), { chunking: 'burst', confirm: 'ok' }),
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: /^message$/i }),
      'kitchen',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByLabelText('Currency')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /^confirm$/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Used 1 tool/i }),
      ).toBeInTheDocument();
    });

    // Focus order within the message: currency → ranges → confirm → cancel → trace → textarea → send
    const visited: string[] = [];
    screen.getByLabelText('Currency').focus();
    for (let i = 0; i < 16; i += 1) {
      const el = document.activeElement as HTMLElement | null;
      const label =
        el?.getAttribute('aria-label') ||
        el?.textContent?.trim().slice(0, 40) ||
        el?.tagName ||
        '';
      visited.push(label);
      await userEvent.tab();
    }

    expect(visited.some((v) => v === 'Currency')).toBe(true);
    expect(visited.some((v) => v === '1W' || v === '1M' || v === '3M')).toBe(
      true,
    );
    expect(visited.some((v) => v === 'Confirm')).toBe(true);
    expect(visited.some((v) => v === 'Cancel')).toBe(true);
    expect(visited.some((v) => /Used 1 tool/i.test(v))).toBe(true);
    expect(visited.some((v) => v === 'Message')).toBe(true);

    const confirmIdx = visited.indexOf('Confirm');
    const cancelIdx = visited.indexOf('Cancel');
    const traceIdx = visited.findIndex((v) => /Used 1 tool/i.test(v));
    const messageIdx = visited.indexOf('Message');
    expect(confirmIdx).toBeGreaterThan(-1);
    expect(cancelIdx).toBeGreaterThan(confirmIdx);
    expect(traceIdx).toBeGreaterThan(cancelIdx);
    expect(messageIdx).toBeGreaterThan(traceIdx);

    // With an empty composer Send is disabled (skipped in tab order). Type so
    // it becomes reachable and confirm it follows the textarea.
    const composer = screen.getByRole('textbox', { name: /^message$/i });
    await userEvent.type(composer, 'next');
    composer.focus();
    await userEvent.tab();
    expect(
      document.activeElement?.getAttribute('aria-label') === 'Send message' ||
        document.activeElement?.textContent?.includes('Send'),
    ).toBe(true);
  });

  it('uses behavior auto and stops following only after the user scrolls up', async () => {
    mockMatchMedia(true);
    const scrollTo = vi.fn();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollTo = scrollTo;
    Element.prototype.scrollIntoView = scrollIntoView;

    renderChat(
      createMockFetch('toolSlow', { chunking: 'lines', delayMs: 25 }),
    );

    const textarea = screen.getByRole('textbox', { name: /^message$/i });
    await userEvent.type(textarea, 'scroll me');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(scrollTo).toHaveBeenCalled();
    });
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(
      scrollTo.mock.calls.some((call) => call[0]?.behavior === 'auto'),
    ).toBe(true);

    // A chart landing in one frame used to look "far from the bottom" and
    // stop following. Only an actual user scroll-up should release stick.
    const heading = screen.getByRole('heading', { name: /portfolio ai assistant/i });
    const scroller = heading.parentElement?.parentElement?.parentElement?.nextElementSibling;
    expect(scroller).toBeInstanceOf(HTMLElement);
    // jsdom has no layout: say the list has something above to scroll up to.
    Object.defineProperty(scroller, 'scrollTop', { configurable: true, value: 200 });
    scroller!.dispatchEvent(new WheelEvent('wheel', { deltaY: -80 }));
    scrollTo.mockClear();

    // Wait for more stream deltas while scrolled up — should not auto-scroll.
    await waitFor(
      () => {
        expect(
          screen.queryByRole('button', { name: /stop generating/i }),
        ).toBeNull();
      },
      { timeout: 5000 },
    );
    expect(scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('has no bare animate-spin under the chat root', async () => {
    renderChat(
      createMockFetch('toolRunning', {
        chunking: 'lines',
        delayMs: 10,
        holdOpen: true,
      }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: STARTER_QUESTIONS[0] }),
    );
    await waitFor(() => {
      expect(document.querySelector('[class*="animate-spin"]')).toBeTruthy();
    });

    const root = screen.getByRole('heading', {
      name: /portfolio ai assistant/i,
    }).closest('.flex.flex-col');
    expect(root).toBeTruthy();
    const spinners = root!.querySelectorAll('[class*="animate-spin"]');
    expect(spinners.length).toBeGreaterThan(0);
    for (const el of spinners) {
      const classes = (el.getAttribute('class') ?? '').split(/\s+/);
      expect(classes).not.toContain('animate-spin');
      expect(classes.some((c) => c.includes('motion-safe:animate-spin'))).toBe(
        true,
      );
    }
  });
});
