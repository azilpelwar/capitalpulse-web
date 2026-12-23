import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ChatTransportProvider } from '@/features/chat/chatTransport';
// Provider wraps ChartCard; useChatTransport is read inside useChartView.
import { ChartCard } from '@/features/chat/charts/ChartCard';
import { ChartRenderBoundary } from '@/features/chat/charts/ChartRenderBoundary';
import { createMockFetch } from '@/features/chat/mocks/mockFetch';
import {
  emptySeriesChart,
  fxRateChart,
  holdingPriceChart,
  holdingsBarChart,
  netWorthChart,
  netWorthVsBenchmarkChart,
  netWorthVsBenchmarkNoBChart,
  netWorthVsBenchmarkPartialBChart,
  singlePointChart,
  allocationPieChart,
  spendingByCategoryChart,
  spendingByMerchantChart,
  spendingTrendChart,
} from '@/features/chat/mocks/fixtures';
import type { ChartPayload } from '@/features/chat/contract';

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

vi.mock('@/design/charts/TimeSeriesChart', () => ({
  TimeSeriesChart: (props: {
    pointMarkers?: boolean;
    currency?: string;
    indianAxis?: boolean;
    secondaryData?: Array<{ time: string; value: number }>;
    valueFormat?: string;
  }) => (
    <div
      data-testid="time-series"
      data-point-markers={String(Boolean(props.pointMarkers))}
      data-currency={props.currency}
      data-indian-axis={String(Boolean(props.indianAxis))}
      data-value-format={props.valueFormat ?? 'currency'}
      data-secondary-count={String(props.secondaryData?.length ?? 0)}
    />
  ),
}));

function renderCard(
  chart: ChartPayload,
  fetchImpl: typeof fetch = createMockFetch('chart', { chunking: 'burst' }),
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ChatTransportProvider
      value={{ fetchImpl, getToken: async () => 'tok' }}
    >
      {children}
    </ChatTransportProvider>
  );
  return render(<ChartCard chart={chart} />, { wrapper });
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

describe('ChartCard', () => {
  beforeEach(() => {
    mockMatchMedia();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('switches currency USD → INR in the summary and values', async () => {
    renderCard(netWorthChart);

    const summary = screen.getByText(/Net worth \(mock\), 3M, USD/i, {
      selector: '.sr-only',
    });
    expect(summary.textContent).toContain('USD');
    expect(summary.textContent).toMatch(/\$/);

    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'INR');

    await waitFor(() => {
      const next = screen.getByText(/Net worth \(mock\), 3M, INR/i, {
        selector: '.sr-only',
      });
      expect(next.textContent).toContain('₹');
      expect(next.textContent).toMatch(/98,35,500|9,835,500|₹/);
    });

    expect(screen.getByTestId('time-series')).toHaveAttribute(
      'data-currency',
      'INR',
    );
    expect(screen.getByTestId('time-series')).toHaveAttribute(
      'data-indian-axis',
      'true',
    );
  });

  it('switches range via GET /chart and shows aria-busy while loading', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const base = createMockFetch('chart', { chunking: 'burst' });
    const fetchImpl: typeof fetch = async (input, init) => {
      if (String(input).includes('/chart') && String(input).includes('range=1M')) {
        await gate;
      }
      return base(input, init);
    };

    renderCard(netWorthChart, fetchImpl);

    const group = screen.getByRole('group', { name: /chart range/i });
    expect(
      within(group).getByRole('button', { name: '3M' }),
    ).toHaveAttribute('aria-pressed', 'true');

    const oneM = within(group).getByRole('button', { name: '1M' });
    await userEvent.click(oneM);

    await waitFor(() => {
      expect(screen.getByRole('figure')).toHaveAttribute('aria-busy', 'true');
    });

    release?.();

    await waitFor(() => {
      expect(screen.getByRole('figure')).toHaveAttribute('aria-busy', 'false');
      expect(
        within(group).getByRole('button', { name: '1M' }),
      ).toHaveAttribute('aria-pressed', 'true');
    });
  });

  it('keeps previous range on UNKNOWN_SYMBOL and shows alert + Retry', async () => {
    const fetchImpl = createMockFetch('chart', {
      chunking: 'burst',
      chartError: 'UNKNOWN_SYMBOL',
    });
    renderCard(netWorthChart, fetchImpl);

    const group = screen.getByRole('group', { name: /chart range/i });
    await userEvent.click(within(group).getByRole('button', { name: '1M' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/unknown symbol/i);
    expect(
      within(group).getByRole('button', { name: '3M' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });

  it('range change with no token shows sign-in, keeps chart, and does not fetch', async () => {
    const fetchImpl = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>
        <ChatTransportProvider
          value={{ fetchImpl, getToken: async () => null }}
        >
          {children}
        </ChatTransportProvider>
      </MemoryRouter>
    );
    render(<ChartCard chart={netWorthChart} />, { wrapper });

    const group = screen.getByRole('group', { name: /chart range/i });
    await userEvent.click(within(group).getByRole('button', { name: '1M' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/session has expired/i);
    expect(
      screen.getByRole('link', { name: /sign in/i }),
    ).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
    expect(
      within(group).getByRole('button', { name: '3M' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('hides currency dropdown for single-key series and range for pie/bar', () => {
    const { unmount } = renderCard(holdingPriceChart);
    expect(screen.queryByLabelText('Currency')).toBeNull();
    unmount();

    const { unmount: u2 } = renderCard(fxRateChart);
    expect(screen.queryByLabelText('Currency')).toBeNull();
    expect(screen.getByRole('heading', { name: 'USD/INR' })).toBeInTheDocument();
    expect(screen.getByText(/Pair: USD\/INR/)).toBeInTheDocument();
    expect(
      screen.getByText(/USD\/INR/, { selector: '.sr-only' }).textContent,
    ).toContain('USD/INR');
    u2();

    const { unmount: u3 } = renderCard(allocationPieChart);
    expect(screen.queryByRole('group', { name: /chart range/i })).toBeNull();
    u3();

    renderCard(holdingsBarChart);
    expect(screen.queryByRole('group', { name: /chart range/i })).toBeNull();
  });

  it('shows empty state with footnote', () => {
    renderCard(emptySeriesChart);
    expect(screen.getByText(/no data for this range/i)).toBeInTheDocument();
    expect(
      screen.getAllByText(/no history available for this range yet/i).length,
    ).toBeGreaterThan(0);
  });

  it('passes pointMarkers for a single-point line', () => {
    renderCard(singlePointChart);
    expect(screen.getByTestId('time-series')).toHaveAttribute(
      'data-point-markers',
      'true',
    );
  });

  it('renders pie legend percentages and bar values for all 10 holdings', () => {
    const { unmount } = renderCard(allocationPieChart);
    expect(screen.getAllByText(/Technology/i).length).toBeGreaterThan(0);
    unmount();

    renderCard(holdingsBarChart);
    expect(screen.getByRole('heading', { name: /Top holdings by value/i })).toBeInTheDocument();
    expect(screen.getAllByText(/ACME/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/JULIET/i).length).toBeGreaterThan(0);
    // Server sends top 10 — client must not drop rows.
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
    // holdings_bar is current value — unsigned, no arrow, no gain colour.
    expect(screen.getByText('$42,000.00')).toBeInTheDocument();
    expect(screen.queryByText('+$42,000.00')).toBeNull();
    expect(screen.queryByText('−$42,000.00')).toBeNull();
    expect(document.querySelector('li svg')).toBeNull();
  });

  it('draws its own arrow on the currency dropdown, so the browser one cannot cover the text', () => {
    renderCard(holdingsBarChart);
    const select = screen.getByLabelText('Currency');
    expect(select).toHaveClass('appearance-none', 'pr-9');
    expect(select.nextElementSibling?.querySelector('svg')).toBeTruthy();
  });

  it('masks pie legend, pie total and bar values when amounts are hidden, but keeps names and shares', async () => {
    const { setAmountsHidden } = await import('@/design/amountVisibility');
    try {
      const shown = renderCard(allocationPieChart);
      expect(screen.getAllByText('$32,000.00').length).toBeGreaterThan(0);
      expect(screen.getByText('32.0%')).toBeInTheDocument();
      shown.unmount();

      setAmountsHidden(true);
      const pie = renderCard(allocationPieChart);
      expect(pie.container.textContent).not.toMatch(/\d{1,3},\d{3}/);
      expect(pie.container.textContent).toContain('••••');
      expect(screen.getAllByText(/Technology/i).length).toBeGreaterThan(0);
      // A share of the total is not an amount.
      expect(screen.getByText('32.0%')).toBeInTheDocument();
      pie.unmount();

      const bar = renderCard(holdingsBarChart);
      expect(bar.container.textContent).not.toMatch(/\d{1,3},\d{3}/);
      expect(screen.queryByText('$42,000.00')).toBeNull();
      expect(screen.getAllByText(/ACME/i).length).toBeGreaterThan(0);
    } finally {
      setAmountsHidden(false);
    }
  });

  it('falls back for unknown type', () => {
    const unknown: ChartPayload = {
      ...netWorthChart,
      type: 'radar' as ChartPayload['type'],
      title: 'Future chart',
      footnotes: ['Server sent a new type.'],
    };
    renderCard(unknown);
    expect(
      screen.getByText(/this chart type isn't supported yet/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Future chart').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/server sent a new type/i).length,
    ).toBeGreaterThan(0);
  });

  it('renders asOf and footnotes', () => {
    renderCard({
      ...netWorthChart,
      footnotes: ['Assumes today\'s share counts.'],
    });
    expect(screen.getAllByText(/As of 2026-10-01/).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Assumes today's share counts/i).length,
    ).toBeGreaterThan(0);
  });

  it('omits the As of line when asOf is missing or blank', () => {
    renderCard({ ...netWorthChart, asOf: '' });
    expect(screen.queryByText(/As of/i)).toBeNull();
    expect(screen.queryByText(/As of\s*\./i)).toBeNull();
  });

  it('is keyboard reachable: select and range buttons', async () => {
    renderCard(netWorthChart);

    const select = screen.getByLabelText('Currency');
    select.focus();
    expect(document.activeElement).toBe(select);

    const group = screen.getByRole('group', { name: /chart range/i });
    const first = within(group).getByRole('button', { name: '1W' });
    first.focus();
    expect(document.activeElement).toBe(first);

    await userEvent.keyboard('{Enter}');
    await waitFor(() => {
      expect(first).toHaveAttribute('aria-pressed', 'true');
    });
  });

  it('leaves no range button pressed when range is not in rangeOptions', () => {
    renderCard({
      ...netWorthChart,
      range: '2Y' as ChartPayload['range'],
    });
    const group = screen.getByRole('group', { name: /chart range/i });
    for (const btn of within(group).getAllByRole('button')) {
      expect(btn).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('renders net_worth_vs_benchmark with secondary series when b is present', () => {
    renderCard(netWorthVsBenchmarkChart);
    const ts = screen.getByTestId('time-series');
    expect(ts).toHaveAttribute('data-value-format', 'percent');
    expect(ts).toHaveAttribute('data-secondary-count', '4');
    expect(
      screen.getByText(/Benchmark is a blended market index \(mock\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText('+7.40%')).toBeInTheDocument();
    expect(screen.queryByText(/\(\+0\.00%\)/)).toBeNull();
    expect(
      screen.getByText(
        'Net worth change includes deposits and withdrawals; not a like-for-like return.',
      ),
    ).toBeInTheDocument();
  });

  it('omits secondary series when b is absent', () => {
    renderCard(netWorthVsBenchmarkNoBChart);
    expect(screen.getByTestId('time-series')).toHaveAttribute(
      'data-secondary-count',
      '0',
    );
  });

  it('passes only points that have b for a partial benchmark series', () => {
    renderCard(netWorthVsBenchmarkPartialBChart);
    expect(screen.getByTestId('time-series')).toHaveAttribute(
      'data-secondary-count',
      '2',
    );
  });

  // 360px layout: drop the tautological jsdom overflow stub; rely on
  // docs/screenshots/m4-16/mobile-360-*.png captured at a true 360 CSS px viewport.

  it('stays mounted for a chart missing series and rangeOptions', () => {
    const malformed = {
      chartId: 'bad',
      kind: 'net_worth',
      type: 'line',
      title: 'Broken chart',
      range: '3M',
      // series / rangeOptions / params / footnotes omitted on purpose
      defaultCurrency: 'USD',
      valueFormat: 'currency',
      asOf: '2026-10-01',
    } as unknown as ChartPayload;

    renderCard(malformed);
    expect(screen.getByRole('heading', { name: /Broken chart/i })).toBeInTheDocument();
    expect(screen.getByText(/no data for this range/i)).toBeInTheDocument();
    expect(screen.queryByText(/NaN/i)).toBeNull();
    expect(screen.queryByText(/undefined/i)).toBeNull();
  });

  it('drops non-numeric and null y values without showing NaN', () => {
    const dirty: ChartPayload = {
      ...holdingsBarChart,
      series: {
        USD: [
          { x: 'ACME', y: 42000 },
          { x: 'BAD', y: Number.NaN },
          { x: 'NULLISH', y: null as unknown as number },
          { x: 'STR', y: 'abc' as unknown as number },
          { x: 'JULIET', y: 5100 },
        ],
      },
    };
    renderCard(dirty);
    expect(screen.getAllByText('$42,000.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$5,100.00').length).toBeGreaterThan(0);
    expect(screen.queryByText(/BAD/i)).toBeNull();
    expect(screen.queryByText(/NULLISH/i)).toBeNull();
    expect(screen.queryByText(/STR/i)).toBeNull();
    expect(screen.queryByText(/NaN/i)).toBeNull();
    expect(screen.queryByText(/\$NaN/i)).toBeNull();
    expect(screen.queryByText(/undefined/i)).toBeNull();
  });

  it('catches a render throw with the unsupported-chart fallback', () => {
    function ThrowingBody(): never {
      throw new Error('boom in chart body');
    }
    const chart = { ...netWorthChart, title: 'Throwing chart' };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ChartRenderBoundary chart={chart}>
        <ThrowingBody />
      </ChartRenderBoundary>,
    );
    expect(screen.getByTestId('chart-error-fallback')).toBeInTheDocument();
    expect(
      screen.getByText(/couldn't display this chart/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Throwing chart')).toBeInTheDocument();
    spy.mockRestore();
  });

  it('recovers from a render error when keyed by chartId + range', () => {
    function MaybeThrow({ shouldThrow }: { shouldThrow: boolean }) {
      if (shouldThrow) {
        throw new Error('boom');
      }
      return <div data-testid="chart-ok">ok body</div>;
    }
    const chart = { ...netWorthChart, title: 'Recover chart' };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(
      <ChartRenderBoundary
        key={`${chart.chartId}:${chart.range ?? ''}`}
        chart={chart}
      >
        <MaybeThrow shouldThrow />
      </ChartRenderBoundary>,
    );
    expect(screen.getByTestId('chart-error-fallback')).toBeInTheDocument();

    const next = { ...chart, range: '1M' as const };
    rerender(
      <ChartRenderBoundary
        key={`${next.chartId}:${next.range ?? ''}`}
        chart={next}
      >
        <MaybeThrow shouldThrow={false} />
      </ChartRenderBoundary>,
    );
    expect(screen.queryByTestId('chart-error-fallback')).toBeNull();
    expect(screen.getByTestId('chart-ok')).toBeInTheDocument();
    spy.mockRestore();
  });

  it('spending by category: one bar each, with the earlier period under it', () => {
    renderCard(spendingByCategoryChart);
    expect(screen.getByRole('heading', { name: 'Spending by category, this month' })).toBeInTheDocument();
    for (const name of ['Groceries', 'Dining', 'Transport', 'Pets']) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
    expect(screen.getByText('C$418.75')).toBeInTheDocument();
    expect(screen.getByText('C$262.30 before')).toBeInTheDocument();
    // A category with nothing in the earlier period says so, not "C$0.00 before".
    expect(screen.getByText('Nothing before')).toBeInTheDocument();
    expect(screen.getByText('Compared with 2026-11-01 to 2026-11-22.')).toBeInTheDocument();
    // One currency, not a timeline: no currency switch and no range buttons.
    expect(screen.queryByLabelText('Currency')).toBeNull();
    expect(screen.queryByRole('group', { name: /chart range/i })).toBeNull();
  });

  it('spending by merchant: works for whatever category the chart names', () => {
    renderCard({
      ...spendingByMerchantChart,
      title: 'Cottage trips by merchant, last month',
      params: { period: 'last_month', category: 'c_cottage_trips' },
    });
    expect(screen.getByRole('heading', { name: 'Cottage trips by merchant, last month' })).toBeInTheDocument();
    expect(screen.getByText('Example Bistro')).toBeInTheDocument();
    expect(screen.getByText('C$88.00 before')).toBeInTheDocument();
  });

  it('spending month by month: upright bars named by month', () => {
    renderCard(spendingTrendChart);
    const figure = screen.getByRole('figure');
    expect(within(figure).getByRole('heading', { name: 'Dining by month' })).toBeInTheDocument();
    expect(within(figure).getAllByText('Dec').length).toBeGreaterThan(0);
    const summary = figure.querySelector('.sr-only');
    expect(summary?.textContent).toContain('December 2026 C$418.75');
    expect(summary?.textContent).toContain('July 2026 C$240.10');
    expect(screen.getByText('December 2026 is month to date.')).toBeInTheDocument();
  });

  it('spending in a currency the app has no symbol for still renders', () => {
    renderCard({ ...spendingTrendChart, series: { EUR: spendingTrendChart.series.CAD! } });
    const summary = screen.getByRole('figure').querySelector('.sr-only');
    expect(summary?.textContent).toContain('418.75 EUR');
  });
});
