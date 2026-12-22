import { describe, expect, it, vi, beforeEach } from 'vitest';
import { StrictMode, type ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OverviewPage from '@/features/overview/OverviewPage';
import { setAmountsHidden } from '@/design/amountVisibility';
import type { AnalyticsBundle } from '@/types/analytics';
import type { Insight } from '@/design/insights';

const fetchAllAnalytics = vi.fn();
const getPortfolio = vi.fn();

vi.mock('@/services/analytics', () => ({
  fetchAllAnalytics: (...args: unknown[]) => fetchAllAnalytics(...args),
}));
vi.mock('@/services/portfolio', () => ({
  portfolioService: { getPortfolio: (...args: unknown[]) => getPortfolio(...args) },
}));
vi.mock('@/features/overview/components/NetWorthTrendChart', () => ({
  default: () => <div data-testid="net-worth-trend" />,
  NET_WORTH_CHART_HEIGHT: 280,
}));
vi.mock('@/features/overview/components/ExportButtons', () => ({
  default: () => <div data-testid="export-buttons" />,
}));
vi.mock('@/features/overview/components/HoldingsMap', () => ({
  default: ({ positions }: { positions: { symbol: string }[] }) => (
    <div data-testid="holdings-map">{positions.map((p) => p.symbol).join(',')}</div>
  ),
}));
// The saved preferences are covered by InsightList's own tests; here the list just prints.
vi.mock('@/design/InsightList', () => ({
  InsightList: ({ insights, max }: { insights: Insight[]; max?: number }) => (
    <ul data-testid="insights">
      {insights.slice(0, max).map((insight) => (
        <li key={insight.id} data-kind={insight.kind}>
          {insight.title as ReactNode} / {insight.sentence as ReactNode}
        </li>
      ))}
    </ul>
  ),
}));
vi.mock('@/contexts/useCurrency', () => ({
  useCurrency: () => ({
    defaultCurrency: 'INR',
    displayCurrency: 'INR',
    ratesAsOf: null,
    convertAmount: (amount: number) => amount,
  }),
}));
vi.mock('@/components/ui/CurrencySwitch', () => ({
  default: ({ value }: { value: string }) => <div data-testid="currency-switch">{value}</div>,
}));

const bundle: AnalyticsBundle = {
  summary: { holdingsCount: 3, currenciesCount: 1, brokersCount: 1, pricesAsOf: '2026-12-18', fxAsOf: '2026-12-20' },
  allocation: {
    byCurrency: [{ currency: 'INR', value: 100000 }],
    byBroker: [{ broker: 'some broker', value: 100000, byCurrency: [{ currency: 'INR', value: 100000 }] }],
    topHoldings: [{ symbol: 'TOP', value: 60000, pnl: 10000, currency: 'INR' }],
  },
  performance: {
    winners: [{ symbol: 'TOP', pnl: 10000, pnlPercentage: 20, currency: 'INR' }],
    losers: [],
    byCurrency: [{ currency: 'INR', value: 100000, invested: 80000, pnl: 20000, dayChange: 500 }],
  },
};

const holdingsResponse = {
  success: true,
  data: [
    { symbol: 'TOP', shares: 1, averagePurchasePrice: 1, currency: 'INR', totalInvested: 50000, currentValue: 60000, pnl: 10000, dayChange: 300 },
    { symbol: 'MID', shares: 1, averagePurchasePrice: 1, currency: 'INR', totalInvested: 20000, currentValue: 30000, pnl: 10000 },
    { symbol: 'LOW', shares: 1, averagePurchasePrice: 1, currency: 'INR', totalInvested: 10000, currentValue: 10000, pnl: 0 },
  ],
};

const renderPage = (ui: ReactNode = <OverviewPage />) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('OverviewPage', () => {
  beforeEach(() => {
    fetchAllAnalytics.mockReset();
    getPortfolio.mockReset();
    getPortfolio.mockResolvedValue(holdingsResponse);
    setAmountsHidden(false);
  });

  it('loads analytics and holdings on mount and renders the overview sections', async () => {
    fetchAllAnalytics.mockResolvedValue(bundle);

    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('overview-headline')).toBeInTheDocument();
    });
    const holdings = await screen.findByRole('region', { name: 'Holdings' });

    expect(fetchAllAnalytics).toHaveBeenCalledTimes(1);
    expect(fetchAllAnalytics.mock.calls[0]?.[0]).toBeInstanceOf(AbortSignal);
    expect(getPortfolio).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('overview-headline')).toHaveTextContent('₹100,000');
    expect(screen.getByTestId('net-worth-trend')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Where the money sits' })).toBeInTheDocument();
    // One Holdings card: movers first, the largest and the map behind its switch.
    expect(within(holdings).getByRole('radio', { name: 'Movers' })).toBeChecked();
    expect(within(holdings).getByRole('link', { name: 'See all 3 holdings' })).toHaveAttribute('href', '/portfolio');
    expect(screen.queryByTestId('holdings-map')).not.toBeInTheDocument();
    fireEvent.click(within(holdings).getByRole('radio', { name: 'Map' }));
    expect(screen.getByTestId('holdings-map')).toHaveTextContent('TOP,MID,LOW');
    // The sections the page no longer has.
    for (const name of ['Movers', 'Largest holdings', 'Where the gain comes from', 'Largest holding']) {
      expect(screen.queryByRole('region', { name })).not.toBeInTheDocument();
    }
    // The gain sits in the one allocation table.
    expect(within(screen.getByRole('region', { name: 'Where the money sits' })).getByText('+₹20,000')).toBeInTheDocument();
    // Freshness replaces the generic description once data is in.
    expect(screen.getByText(/^Prices as of .*2026.* · FX as of .*2026/)).toBeInTheDocument();
    // Quick actions live in the header.
    expect(screen.getByRole('button', { name: 'Add holding' })).toBeInTheDocument();
    expect(screen.getByTestId('export-buttons')).toBeInTheDocument();
  });

  it('shows insights worked out from the holdings, at most three, and masks their amounts', async () => {
    fetchAllAnalytics.mockResolvedValue(bundle);

    const { rerender } = renderPage();

    await waitFor(() => expect(screen.getByTestId('insights').children.length).toBeGreaterThan(0));
    const list = screen.getByTestId('insights');
    expect(list.children.length).toBeLessThanOrEqual(3);
    expect(list.querySelector('[data-kind="holding_concentration"]')).toHaveTextContent(
      'TOP is 60% of your investments / It is worth ₹60,000.',
    );

    setAmountsHidden(true);
    rerender(
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('insights')).toHaveTextContent('It is worth ₹••••.');
    expect(screen.getByTestId('insights').textContent).not.toMatch(/₹\d/);
    expect(screen.getByTestId('overview-headline')).toHaveTextContent('₹••••');
  });

  it('keeps working from analytics data when the holdings request fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchAllAnalytics.mockResolvedValue(bundle);
    getPortfolio.mockRejectedValue(new Error('down'));

    renderPage();

    await waitFor(() => expect(screen.getByText(/Could not load every holding/)).toBeInTheDocument());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('overview-headline')).toHaveTextContent('₹100,000');
    // Lists fall back to the analytics top holdings; no insight is made from partial data.
    expect(screen.getByRole('region', { name: 'Holdings' })).toHaveTextContent('TOP');
    expect(screen.getByTestId('insights').children).toHaveLength(0);

    getPortfolio.mockResolvedValue(holdingsResponse);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Map' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('radio', { name: 'Map' }));
    expect(screen.getByTestId('holdings-map')).toHaveTextContent('TOP,MID,LOW');
  });

  it('reloads analytics and holdings on Refresh', async () => {
    fetchAllAnalytics.mockResolvedValue(bundle);
    renderPage();
    await waitFor(() => expect(screen.getByTestId('overview-headline')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(fetchAllAnalytics).toHaveBeenCalledTimes(2));
    expect(getPortfolio).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.getByTestId('overview-headline')).toBeInTheDocument());
  });

  it('starts the currency switch in the default currency from Settings', async () => {
    fetchAllAnalytics.mockResolvedValue(bundle);

    renderPage();

    expect(screen.getByTestId('currency-switch')).toHaveTextContent('INR');
    await waitFor(() => {
      expect(screen.getByTestId('overview-headline')).toBeInTheDocument();
    });
  });

  it('shows an error alert when analytics fail to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchAllAnalytics.mockRejectedValue(new Error('boom'));

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('boom')).toBeInTheDocument();
    });
    expect(screen.getByText('Try again')).toBeInTheDocument();
  });

  it('aborts the mount fetch on unmount without surfacing an error', async () => {
    const signals: AbortSignal[] = [];
    fetchAllAnalytics.mockImplementation((signal?: AbortSignal) => {
      if (signal) {
        signals.push(signal);
      }
      return new Promise((_resolve, reject) => {
        const onAbort = () => {
          signal?.removeEventListener('abort', onAbort);
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        };
        if (signal?.aborted) {
          onAbort();
          return;
        }
        signal?.addEventListener('abort', onAbort);
      });
    });

    const { unmount } = renderPage();

    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(false);

    unmount();

    expect(signals[0]?.aborted).toBe(true);
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  it('keeps the skeleton under StrictMode until data arrives', async () => {
    const resolvers: Array<(value: AnalyticsBundle) => void> = [];
    fetchAllAnalytics.mockImplementation((signal?: AbortSignal) => {
      return new Promise<AnalyticsBundle>((resolve, reject) => {
        const onAbort = () => {
          signal?.removeEventListener('abort', onAbort);
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        };
        if (signal?.aborted) {
          onAbort();
          return;
        }
        signal?.addEventListener('abort', onAbort);
        resolvers.push((value) => {
          signal?.removeEventListener('abort', onAbort);
          if (signal?.aborted) {
            onAbort();
            return;
          }
          resolve(value);
        });
      });
    });

    renderPage(
      <StrictMode>
        <OverviewPage />
      </StrictMode>,
    );

    expect(screen.queryByText('No data available')).not.toBeInTheDocument();
    expect(screen.getByTestId('overview-loading')).toBeInTheDocument();

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryByText('No data available')).not.toBeInTheDocument();
    expect(screen.getByTestId('overview-loading')).toBeInTheDocument();

    const resolveLatest = resolvers[resolvers.length - 1];
    expect(resolveLatest).toBeTypeOf('function');
    await act(async () => {
      resolveLatest?.(bundle);
    });

    await waitFor(() => {
      expect(screen.getByTestId('overview-headline')).toBeInTheDocument();
    });
    expect(screen.queryByText('No data available')).not.toBeInTheDocument();
  });
});
