import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ChatTransportProvider } from '@/features/chat/chatTransport';
// Shared transport for useChat + chart range fetches.
import { ChatView } from '@/features/chat/ChatView';
import { useChat } from '@/features/chat/useChat';
import { createMockFetch } from '@/features/chat/mocks/mockFetch';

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

function ContextHarness({ fetchImpl }: { fetchImpl: typeof fetch }) {
  const chat = useChat({
    fetchImpl,
    getToken: async () => 'test-token',
    getContext: () => ({ page: 'spending', items: [{ label: 'Category', value: 'Groceries' }] }),
  });
  return <ChatView {...chat} embedded contextSlot={<p>Looking at Spending</p>} />;
}

function renderChat(fetchImpl: typeof fetch) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter>{children}</MemoryRouter>
  );
  return render(<Harness fetchImpl={fetchImpl} />, { wrapper });
}

function mockMatchMedia(): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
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

describe('ChatView streaming UI', () => {
  beforeEach(() => {
    vi.useRealTimers();
    Element.prototype.scrollIntoView = vi.fn();
    mockMatchMedia();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sets aria-live=polite on the streaming assistant message', async () => {
    const fetchImpl = createMockFetch('text', { chunking: 'lines', delayMs: 20 });
    renderChat(fetchImpl);

    await userEvent.type(
      screen.getByPlaceholderText(/ask me about your portfolio/i),
      'hello live',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(document.querySelector('[aria-live="polite"]')).toBeTruthy();
    });

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /stop generating/i })).toBeNull();
    });
  });

  it('exposes a keyboard-reachable Stop button while streaming', async () => {
    const fetchImpl = createMockFetch('text', { chunking: 'lines', delayMs: 40 });
    renderChat(fetchImpl);

    const input = screen.getByPlaceholderText(/ask me about your portfolio/i);
    await userEvent.type(input, 'stop please');
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    const stop = await screen.findByRole('button', { name: /stop generating/i });
    expect(stop).toBeEnabled();

    stop.focus();
    expect(document.activeElement).toBe(stop);

    await userEvent.click(stop);

    await waitFor(() => {
      expect(screen.getByText('Stopped')).toBeInTheDocument();
    });
  });

  it('renders markdown from a completed text stream', async () => {
    const fetchImpl = createMockFetch('text', { chunking: 'burst' });
    renderChat(fetchImpl);

    await userEvent.type(
      screen.getByPlaceholderText(/ask me about your portfolio/i),
      'markdown',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /portfolio snapshot/i })).toBeInTheDocument();
    });
  });

  it('does not mask the question or the answer prose when amounts are hidden', async () => {
    const { setAmountsHidden } = await import('@/design/amountVisibility');
    setAmountsHidden(true);
    try {
      renderChat(createMockFetch('text', { chunking: 'burst' }));
      await userEvent.type(
        screen.getByPlaceholderText(/ask me about your portfolio/i),
        'Is $1,234.56 a lot?',
      );
      await userEvent.click(screen.getByRole('button', { name: /send/i }));

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /portfolio snapshot/i })).toBeInTheDocument();
      });
      // The user's own words stay as typed, in the accent-tinted bubble.
      const question = screen.getByText('Is $1,234.56 a lot?');
      expect(question.closest('[class*="bg-cp-accent-soft"]')).not.toBeNull();
      expect(document.body.textContent).not.toContain('••••');
    } finally {
      setAmountsHidden(false);
    }
  });

  it('shows Connection lost with Retry for connectionDrop', async () => {
    const fetchImpl = createMockFetch('connectionDrop', { chunking: 'burst' });
    renderChat(fetchImpl);

    await userEvent.type(
      screen.getByPlaceholderText(/ask me about your portfolio/i),
      'drop',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByText(/connection lost/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });

  it('shows 429 reset notice', async () => {
    const fetchImpl = createMockFetch({
      kind: 'error',
      status: 429,
      code: 'USAGE_LIMIT',
      resetAt: '2026-10-20T20:00:00.000Z',
    });
    renderChat(fetchImpl);

    await userEvent.type(
      screen.getByPlaceholderText(/ask me about your portfolio/i),
      'limit',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByText(/chat limit/i)).toBeInTheDocument();
    });
  });

  it('shows 503 paused message', async () => {
    const fetchImpl = createMockFetch({
      kind: 'error',
      status: 503,
      code: 'CHAT_DISABLED',
    });
    renderChat(fetchImpl);

    await userEvent.type(
      screen.getByPlaceholderText(/ask me about your portfolio/i),
      'paused',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByText('Assistant paused for today')).toBeInTheDocument();
    });
  });
});

async function sendChat(message: string): Promise<void> {
  await userEvent.type(
    screen.getByPlaceholderText(/ask me about your portfolio/i),
    message,
  );
  await userEvent.click(screen.getByRole('button', { name: /send/i }));
}

describe('ChatView tool trace', () => {
  beforeEach(() => {
    vi.useRealTimers();
    Element.prototype.scrollIntoView = vi.fn();
    mockMatchMedia();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders tools scenario with check icon and 42 ms', async () => {
    renderChat(createMockFetch('tools', { chunking: 'burst' }));
    await sendChat('tools');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Used 1 tool/i })).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /Used 1 tool/i }));
    expect(screen.getByText('Reading your holdings: completed in 42 ms')).toBeInTheDocument();
    expect(screen.getByText('42 ms')).toBeInTheDocument();
    expect(screen.getByText(/I read your holdings/i)).toBeInTheDocument();

    const chip = 'Which holding is the largest share of the portfolio?';
    expect(screen.getByText('Suggested follow-ups')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: chip }));
    await waitFor(() => {
      const nodes = screen.getAllByText(chip);
      expect(nodes.some((node) => node.tagName !== 'BUTTON')).toBe(true);
    });
  });

  it('matches parallelTools by toolCallId with one warning', async () => {
    renderChat(createMockFetch('parallelTools', { chunking: 'burst' }));
    await sendChat('parallel');

    await waitFor(() => {
      expect(screen.getByText(/Holdings loaded/i)).toBeInTheDocument();
    });

    // Expand collapsed panel after done.
    await userEvent.click(screen.getByRole('button', { name: /Used 2 tools/i }));
    expect(screen.getByText('Reading your holdings: completed in 55 ms')).toBeInTheDocument();
    expect(screen.getByText('Checking exchange rates: failed')).toBeInTheDocument();
    expect(screen.getByText('55 ms')).toBeInTheDocument();
    expect(screen.getByText('18 ms')).toBeInTheDocument();
  });

  it('renders toolLimit with 9 rows and a warning on the 9th', async () => {
    renderChat(createMockFetch('toolLimit', { chunking: 'burst' }));
    await sendChat('limit');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Used 9 tools/i })).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /Used 9 tools/i }));
    expect(screen.getAllByRole('listitem')).toHaveLength(9);
    expect(screen.getByText(/Searching the help library: failed/i)).toBeInTheDocument();
  });

  it('shows a spinner for toolRunning and interrupts on Stop', async () => {
    renderChat(
      createMockFetch('toolRunning', { chunking: 'lines', delayMs: 10, holdOpen: true }),
    );
    await sendChat('running');

    await waitFor(() => {
      expect(screen.getByText(/Reading your holdings: in progress/i)).toBeInTheDocument();
    });
    expect(document.querySelector('[class*="motion-safe:animate-spin"]')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /stop generating/i }));

    await waitFor(() => {
      expect(screen.getByText('Stopped')).toBeInTheDocument();
    });
    const summary = screen.getByRole('button', {
      name: /Used 1 tool.*didn't finish/i,
    });
    expect(summary).toBeInTheDocument();
    await userEvent.click(summary);
    expect(screen.getByText(/Reading your holdings: didn't finish/i)).toBeInTheDocument();
    expect(document.querySelector('[class*="animate-spin"]')).toBeNull();
  });

  it('toolDrop shows interrupted + Connection lost; Retry clears old rows', async () => {
    let call = 0;
    const fetchImpl: typeof fetch = async (input, init) => {
      call += 1;
      if (call === 1) {
        return createMockFetch('toolDrop', { chunking: 'burst' })(input, init);
      }
      return createMockFetch('tools', { chunking: 'burst' })(input, init);
    };
    renderChat(fetchImpl);
    await sendChat('drop');

    await waitFor(() => {
      expect(screen.getByText(/connection lost/i)).toBeInTheDocument();
    });
    const summary = screen.getByRole('button', {
      name: /Used 1 tool.*didn't finish/i,
    });
    await userEvent.click(summary);
    expect(screen.getByText(/Reading your holdings: didn't finish/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Used 1 tool/i })).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /Used 1 tool/i }));
    expect(screen.getByText('Reading your holdings: completed in 42 ms')).toBeInTheDocument();
    expect(screen.queryByText(/didn't finish/i)).toBeNull();
    expect(screen.queryByText(/Still reading your holdings/i)).toBeNull();
  });

  it('toolErrorThenText keeps streaming after a warning row', async () => {
    renderChat(createMockFetch('toolErrorThenText', { chunking: 'burst' }));
    await sendChat('err then text');

    await waitFor(() => {
      expect(screen.getByText(/I can still summarize what I know/i)).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /Used 1 tool/i }));
    expect(screen.getByText('Reading your holdings: failed')).toBeInTheDocument();
  });

  it('toolOrphanEnd shows the fallback label', async () => {
    renderChat(createMockFetch('toolOrphanEnd', { chunking: 'burst' }));
    await sendChat('orphan');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Used 1 tool/i })).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /Used 1 tool/i }));
    expect(screen.getByText('Working on a step')).toBeInTheDocument();
    expect(screen.getByText(/Working on a step: completed/i)).toBeInTheDocument();
  });

  it('toolUnknownStatus renders a warning row', async () => {
    renderChat(createMockFetch('toolUnknownStatus', { chunking: 'burst' }));
    await sendChat('unknown status');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Used 1 tool/i })).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /Used 1 tool/i }));
    expect(screen.getByText('Reading your holdings: failed')).toBeInTheDocument();
  });

  it('produces the same tool trace for burst and split chunking', async () => {
    const burstRoot = renderChat(createMockFetch('parallelTools', { chunking: 'burst' }));
    await sendChat('burst');
    await waitFor(() => {
      expect(screen.getByText(/Holdings loaded/i)).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /Used 2 tools/i }));
    const burstOk = screen.getByText('Reading your holdings: completed in 55 ms').textContent;
    const burstWarn = screen.getByText('Checking exchange rates: failed').textContent;
    burstRoot.unmount();

    renderChat(createMockFetch('parallelTools', { chunking: 'split' }));
    await sendChat('split');
    await waitFor(() => {
      expect(screen.getByText(/Holdings loaded/i)).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /Used 2 tools/i }));
    expect(screen.getByText('Reading your holdings: completed in 55 ms').textContent).toBe(
      burstOk,
    );
    expect(screen.getByText('Checking exchange rates: failed').textContent).toBe(burstWarn);
  });

  it('keeps aria-live=polite on the streaming message text wrapper', async () => {
    renderChat(createMockFetch('tools', { chunking: 'lines', delayMs: 25 }));
    await sendChat('live region');

    await waitFor(() => {
      expect(document.querySelector('[aria-live="polite"]')).toBeTruthy();
    });

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /stop generating/i })).toBeNull();
    });
  });
});

describe('ChatView inline charts', () => {
  beforeEach(() => {
    vi.useRealTimers();
    Element.prototype.scrollIntoView = vi.fn();
    mockMatchMedia();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the chart-error fallback in stream order when chartId/type are missing', () => {
    const messages = [
      {
        id: 'u1',
        role: 'user' as const,
        text: 'show chart',
        createdAt: 1,
      },
      {
        id: 'a1',
        role: 'assistant' as const,
        status: 'done' as const,
        segments: [
          { kind: 'text' as const, text: 'Before the broken chart.' },
          {
            kind: 'chart_error' as const,
            title: 'Broken stream chart',
            asOf: '2026-10-01',
          },
          { kind: 'text' as const, text: 'After the broken chart.' },
        ],
        toolTrace: [],
        requestText: 'show chart',
        attempt: 0,
        createdAt: 2,
      },
    ];
    const noop = () => {};
    render(
      <MemoryRouter>
        <ChatView
          messages={messages}
          inputMessage=""
          setInputMessage={noop}
          isStreaming={false}
          messagesEndRef={{ current: null }}
          sendMessage={noop}
          stop={noop}
          retry={noop}
          inputError={null}
          notice={null}
          decideAction={async () => ({ kind: 'aborted' })}
        />
      </MemoryRouter>,
    );

    const before = screen.getByText(/Before the broken chart/i);
    const fallback = screen.getByTestId('chart-error-fallback');
    const after = screen.getByText(/After the broken chart/i);

    expect(fallback).toHaveTextContent(/couldn't display this chart/i);
    expect(fallback).toHaveTextContent('Broken stream chart');
    expect(
      before.compareDocumentPosition(fallback) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      fallback.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('renders chartMulti text and charts in stream order', async () => {
    renderChat(createMockFetch('chartMulti', { chunking: 'burst' }));
    await sendChat('multi');

    await waitFor(() => {
      expect(screen.getByText(/First, your net worth trend/i)).toBeInTheDocument();
    });

    const text1 = screen.getByText(/First, your net worth trend/i);
    const chart1 = screen.getByRole('heading', { name: /Net worth \(mock\)/i });
    const text2 = screen.getByText(/And here is allocation by sector/i);
    const chart2 = screen.getByRole('heading', {
      name: /Allocation by sector \(mock\)/i,
    });
    const text3 = screen.getByText(/Figures are illustrative only/i);

    // DOM order: text → chart → text → chart → text (B1 / page 3).
    expect(
      text1.compareDocumentPosition(chart1) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      chart1.compareDocumentPosition(text2) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      text2.compareDocumentPosition(chart2) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      chart2.compareDocumentPosition(text3) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Tester probe: line-chart heading precedes the following paragraph.
    expect(
      chart1.compareDocumentPosition(text2) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('range switch inside chat uses the transport fetchImpl', async () => {
    const fetchImpl = createMockFetch('chart', { chunking: 'burst' });
    renderChat(fetchImpl);
    await sendChat('chart range');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Net worth \(mock\)/i }),
      ).toBeInTheDocument();
    });

    const group = screen.getByRole('group', { name: /chart range/i });
    await userEvent.click(within(group).getByRole('button', { name: '1M' }));

    await waitFor(() => {
      expect(
        within(group).getByRole('button', { name: '1M' }),
      ).toHaveAttribute('aria-pressed', 'true');
    });
  });

  it('range switch on an earlier chart still works after a pre-stream 503', async () => {
    let call = 0;
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('/chart')) {
        return createMockFetch('chart', { chunking: 'burst' })(input, init);
      }
      call += 1;
      if (call === 1) {
        return createMockFetch('chart', { chunking: 'burst' })(input, init);
      }
      return createMockFetch({
        kind: 'error',
        status: 503,
        code: 'CHAT_DISABLED',
      })(input, init);
    };

    renderChat(fetchImpl);
    await sendChat('first chart');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Net worth \(mock\)/i }),
      ).toBeInTheDocument();
    });

    await sendChat('second fails');
    await waitFor(() => {
      expect(screen.getByText('Assistant paused for today')).toBeInTheDocument();
    });

    const group = screen.getByRole('group', { name: /chart range/i });
    await userEvent.click(within(group).getByRole('button', { name: '1W' }));
    await waitFor(() => {
      expect(
        within(group).getByRole('button', { name: '1W' }),
      ).toHaveAttribute('aria-pressed', 'true');
    });
  });

  it('Retry of a turn remounts chart cards with a fresh key', async () => {
    let call = 0;
    const fetchImpl: typeof fetch = async (input, init) => {
      if (String(input).includes('/chart')) {
        return createMockFetch('chart', { chunking: 'burst' })(input, init);
      }
      call += 1;
      if (call === 1) {
        return createMockFetch('connectionDrop', { chunking: 'burst' })(
          input,
          init,
        );
      }
      return createMockFetch('chart', { chunking: 'burst' })(input, init);
    };

    renderChat(fetchImpl);
    await sendChat('drop then chart');

    await waitFor(() => {
      expect(screen.getByText(/connection lost/i)).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Net worth \(mock\)/i }),
      ).toBeInTheDocument();
    });
  });
});

describe('ChatView confirm cards', () => {
  beforeEach(() => {
    vi.useRealTimers();
    Element.prototype.scrollIntoView = vi.fn();
    mockMatchMedia();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('pendingActionMulti renders 3 cards after text and before the trace', async () => {
    renderChat(
      createMockFetch('pendingActionMulti', { chunking: 'burst', confirm: 'ok' }),
    );
    await sendChat('multi');

    await waitFor(() => {
      expect(screen.getByText(/I prepared a few changes/i)).toBeInTheDocument();
    });

    const cards = screen.getAllByRole('group');
    expect(cards).toHaveLength(3);

    // DOM order: text body → cards → tool trace
    const textNode = screen.getByText(/I prepared a few changes/i);
    const firstCard = cards[0]!;
    // Cards sit outside AssistantBody (where per-text aria-live wrappers live).
    const assistantBody = textNode.closest('.space-y-2');
    expect(assistantBody).toBeTruthy();
    for (const card of cards) {
      expect(assistantBody!.contains(card)).toBe(false);
    }
    const traceToggle = screen.getByRole('button', { name: /Used 1 tool/i });
    expect(
      textNode.compareDocumentPosition(firstCard) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      firstCard.compareDocumentPosition(traceToggle) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('deciding one card leaves the others pending', async () => {
    renderChat(
      createMockFetch('pendingActionMulti', { chunking: 'burst', confirm: 'ok' }),
    );
    await sendChat('multi decide');

    await waitFor(() => {
      expect(screen.getAllByRole('group')).toHaveLength(3);
    });

    const cards = screen.getAllByRole('group');
    const firstConfirm = within(cards[0]!).getByRole('button', {
      name: /^confirm$/i,
    });
    await userEvent.click(firstConfirm);

    await waitFor(() => {
      expect(
        within(cards[0]!).getByTestId('confirm-status-confirmed'),
      ).toBeInTheDocument();
    });

    expect(
      within(cards[1]!).getByRole('button', { name: /^confirm$/i }),
    ).toBeEnabled();
    expect(
      within(cards[2]!).getByRole('button', { name: /^confirm$/i }),
    ).toBeEnabled();
  });

  it('Retry of the turn remounts fresh confirm cards', async () => {
    let call = 0;
    const fetchImpl: typeof fetch = async (input, init) => {
      call += 1;
      if (call === 1) {
        return createMockFetch('connectionDrop', { chunking: 'burst' })(
          input,
          init,
        );
      }
      return createMockFetch('pendingAction', {
        chunking: 'burst',
        confirm: 'ok',
      })(input, init);
    };
    renderChat(fetchImpl);
    await sendChat('retry cards');

    await waitFor(() => {
      expect(screen.getByText(/connection lost/i)).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/I prepared a change for you to confirm/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('group')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^confirm$/i })).toBeEnabled();
  });

  it('confirm requests go through the fetchImpl passed to useChat', async () => {
    const inner = createMockFetch('pendingAction', {
      chunking: 'burst',
      confirm: 'ok',
    });
    const confirmUrls: string[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes('/chat/confirm')) {
        confirmUrls.push(url);
      }
      return inner(input, init);
    };

    renderChat(fetchImpl);
    await sendChat('confirm via fetch');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^confirm$/i })).toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: /^confirm$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('confirm-status-confirmed')).toBeInTheDocument();
    });
    expect(confirmUrls.length).toBeGreaterThan(0);
    expect(confirmUrls[0]).toContain('/chat/confirm');
  });
});

describe('ChatView follow-up chips', () => {
  beforeEach(() => {
    mockMatchMedia();
  });

  function assistant(
    id: string,
    stopReason: 'end_turn' | 'max_tokens' | 'content_filtered',
  ) {
    return {
      id,
      role: 'assistant' as const,
      status: 'done' as const,
      stopReason,
      segments: [{ kind: 'text' as const, text: `Answer ${id}` }],
      toolTrace: [],
      requestText: 'question',
      attempt: 0,
      createdAt: 2,
    };
  }

  function renderMessages(
    messages: Parameters<typeof ChatView>[0]['messages'],
  ) {
    const noop = () => {};
    render(
      <MemoryRouter>
        <ChatView
          messages={messages}
          inputMessage=""
          setInputMessage={noop}
          isStreaming={false}
          messagesEndRef={{ current: null }}
          sendMessage={noop}
          stop={noop}
          retry={noop}
          inputError={null}
          notice={null}
          decideAction={async () => ({ kind: 'aborted' })}
        />
      </MemoryRouter>,
    );
  }

  it('shows chips only under the latest assistant message that finished normally', () => {
    renderMessages([
      { id: 'u1', role: 'user', text: 'first', createdAt: 1 },
      assistant('a1', 'end_turn'),
      { id: 'u2', role: 'user', text: 'second', createdAt: 3 },
      assistant('a2', 'max_tokens'),
    ]);

    expect(screen.getAllByText('Suggested follow-ups')).toHaveLength(1);
    expect(screen.getByText('Answer a1')).toBeInTheDocument();
    expect(screen.getByText('Answer a2')).toBeInTheDocument();
  });

  it('hides chips when the latest answer was filtered', () => {
    renderMessages([
      { id: 'u1', role: 'user', text: 'first', createdAt: 1 },
      assistant('a1', 'end_turn'),
      assistant('a2', 'content_filtered'),
    ]);

    expect(screen.queryByText('Suggested follow-ups')).not.toBeInTheDocument();
  });
});

describe('ChatView with page context', () => {
  it('always shows the one-line disclaimer', () => {
    renderChat(createMockFetch('text', { chunking: 'burst' }));
    expect(screen.getByTestId('chat-disclaimer')).toHaveTextContent('AI can make mistakes. Not financial advice.');
  });

  it('labels a sent question with what was open, and drops its own title bar inside the drawer', async () => {
    render(<ContextHarness fetchImpl={createMockFetch('text', { chunking: 'burst' })} />, {
      wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>,
    });
    expect(screen.queryByText('Portfolio AI Assistant')).not.toBeInTheDocument();
    expect(screen.getByText('Looking at Spending')).toBeInTheDocument();
    expect(screen.getByTestId('chat-disclaimer')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'What did I spend?' } });
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(await screen.findByTestId('asked-on')).toHaveTextContent('Asked on Spending · Groceries');
  });
});
