import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import NetWorthTrendChart from '@/features/overview/components/NetWorthTrendChart';
import { historySubtitle } from '@/features/overview/components/netWorthHistorySubtitle';
import type { AnalyticsSummary, NetWorthHistory } from '@/types/analytics';

const getHistory = vi.fn();

vi.mock('@/services/analytics', () => ({
  analyticsService: { getHistory: (...args: unknown[]) => getHistory(...args) },
}));

vi.mock('@/hooks/useDisplayCurrency', () => ({
  useDisplayCurrency: () => ({
    displayCurrency: 'CAD',
    convertAmount: (amount: number) => amount,
  }),
}));

vi.mock('@/design/charts', () => ({
  formatChartMoney: (value: number) => `C$${value}`,
  TimeSeriesChart: ({ data }: { data: Array<{ time: string; value: number }> }) => (
    <div data-testid="series">{data.map((p) => `${p.time}=${p.value}`).join(',')}</div>
  ),
}));

const summary = { totalValue: 1000, totalInvested: 800, dayChangePercentage: 1 } as unknown as AnalyticsSummary;

function history(points: NetWorthHistory['points']): NetWorthHistory {
  return { currency: 'CAD', range: '1Y', points, firstActualDate: null, method: '' };
}

describe('NetWorthTrendChart', () => {
  beforeEach(() => {
    getHistory.mockReset();
  });

  it('plots server history as returned', async () => {
    getHistory.mockResolvedValue(
      history([
        { date: '2026-12-18', value: 900, estimated: true, source: 'estimated' },
        { date: '2026-12-20', value: 1000, estimated: false, source: 'actual' },
      ]),
    );
    render(<NetWorthTrendChart summary={summary} />);
    expect(await screen.findByTestId('series')).toHaveTextContent('2026-12-18=900,2026-12-20=1000');
  });

  it('shows a message instead of a made-up curve when there is no history yet', async () => {
    getHistory.mockResolvedValue(history([]));
    render(<NetWorthTrendChart summary={summary} />);
    expect(await screen.findByRole('status')).toHaveTextContent(/History appears once prices/);
    expect(screen.queryByTestId('series')).not.toBeInTheDocument();
    expect(screen.getByText('No history yet')).toBeInTheDocument();
  });

  it('says so when history fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getHistory.mockRejectedValue(new Error('boom'));
    render(<NetWorthTrendChart summary={summary} />);
    expect(await screen.findByRole('status')).toHaveTextContent(/Could not load your history/);
    expect(screen.queryByTestId('series')).not.toBeInTheDocument();
  });
});

describe('historySubtitle', () => {
  it('labels nightly-only history as real', () => {
    expect(historySubtitle(history([{ date: '2026-12-21', value: 1, estimated: false, source: 'actual' }]))).toBe(
      'Portfolio value over time',
    );
  });

  it('names where the estimate ends and rebuilt history starts', () => {
    const text = historySubtitle(
      history([
        { date: '2025-12-22', value: 1, estimated: true, source: 'estimated' },
        { date: '2026-03-02', value: 2, estimated: false, source: 'rebuilt' },
        { date: '2026-12-21', value: 3, estimated: false, source: 'actual' },
      ]),
    );
    expect(text).toMatch(/^Estimated \(today's holdings at past prices\) until .+, then rebuilt from your transactions$/);
  });

  it('labels fully rebuilt history', () => {
    expect(
      historySubtitle(history([{ date: '2026-03-02', value: 2, estimated: false, source: 'rebuilt' }])),
    ).toBe('Rebuilt from your transactions, then actual nightly values');
  });

  it('reads points from older servers without source', () => {
    expect(historySubtitle(history([{ date: '2026-03-02', value: 2, estimated: true }]))).toBe(
      "Estimated: today's holdings at past prices",
    );
  });
});
