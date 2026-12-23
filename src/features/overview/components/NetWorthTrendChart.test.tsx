import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { setAmountsHidden } from '@/design/amountVisibility';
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

let hover: ((point: { time: string; value: number } | null) => void) | undefined;

vi.mock('@/design/charts', () => ({
  TimeSeriesChart: ({
    data,
    onHover,
  }: {
    data: Array<{ time: string; value: number }>;
    onHover?: (point: { time: string; value: number } | null) => void;
  }) => {
    hover = onHover;
    return <div data-testid="series">{data.map((p) => `${p.time}=${p.value}`).join(',')}</div>;
  },
}));

const summary = { totalValue: 1000, totalInvested: 800, dayChangePercentage: 1 } as unknown as AnalyticsSummary;

function history(points: NetWorthHistory['points']): NetWorthHistory {
  return { currency: 'CAD', range: '1Y', points, firstActualDate: null, method: '' };
}

describe('NetWorthTrendChart', () => {
  beforeEach(() => {
    getHistory.mockReset();
    setAmountsHidden(false);
  });

  it('leads with today from the history itself (its last point), not a separate total', async () => {
    getHistory.mockResolvedValue({
      ...history([
        { date: '2026-11-21', value: 40000, estimated: true, source: 'estimated' },
        { date: '2026-12-21', value: 50433.9, estimated: false, source: 'actual' },
      ]),
      current: { date: '2026-12-21', value: 50433.9 },
    });
    // The summary total differs on purpose: the card must not mix the two.
    render(<NetWorthTrendChart summary={summary} />);
    await screen.findByTestId('series');
    expect(screen.getByTestId('trend-headline')).toHaveTextContent('C$50,434');
    expect(screen.getByText(/\+C\$10,434 \(26\.1%\)/)).toBeInTheDocument();
    expect(screen.getByTestId('trend-dates')).toHaveTextContent(/^since .*2026$/);
    expect(screen.getByText(/ · Deposits and withdrawals included$/)).toBeInTheDocument();
  });

  it('shows the hovered day in the headline, flags an estimated point, and goes back to today', async () => {
    getHistory.mockResolvedValue(
      history([
        { date: '2026-12-01', value: 1000, estimated: true, source: 'estimated' },
        { date: '2026-12-10', value: 1500, estimated: true, source: 'estimated' },
        { date: '2026-12-21', value: 2000, estimated: false, source: 'actual' },
      ]),
    );
    render(<NetWorthTrendChart summary={summary} />);
    await screen.findByTestId('series');
    expect(screen.getByTestId('trend-headline')).toHaveTextContent('C$2,000');

    act(() => hover?.({ time: '2026-12-10', value: 1500 }));
    expect(screen.getByTestId('trend-headline')).toHaveTextContent('C$1,500');
    expect(screen.getByText(/\+C\$500 \(50\.0%\)/)).toBeInTheDocument();
    expect(screen.getByText('Estimated')).toBeInTheDocument();
    // The date and the flag share one line that never wraps, so the chart does not move under the pointer.
    expect(screen.getByTestId('trend-dates')).toHaveClass('h-6', 'whitespace-nowrap');
    expect(screen.getByTestId('trend-dates')).toHaveTextContent(/ to .*Estimated$/);

    fireEvent.click(screen.getByRole('button', { name: 'Back to today' }));
    expect(screen.getByTestId('trend-headline')).toHaveTextContent('C$2,000');
    expect(screen.queryByText('Estimated')).not.toBeInTheDocument();
  });

  it('asks for the picked range and masks the headline when amounts are hidden', async () => {
    getHistory.mockResolvedValue(history([{ date: '2026-12-21', value: 2000, estimated: false, source: 'actual' }]));
    const { rerender } = render(<NetWorthTrendChart summary={summary} />);
    await screen.findByTestId('series');
    expect(getHistory.mock.calls[0]?.slice(0, 2)).toEqual(['1Y', 'CAD']);

    getHistory.mockResolvedValue({ ...history([{ date: '2026-12-21', value: 2000, estimated: false, source: 'actual' }]), range: '3M' });
    fireEvent.click(screen.getByRole('radio', { name: '3M' }));
    expect(getHistory.mock.calls.at(-1)?.slice(0, 2)).toEqual(['3M', 'CAD']);
    await screen.findByTestId('series');

    // The page re-renders when "hide amounts" flips (AmountsAware).
    setAmountsHidden(true);
    rerender(<NetWorthTrendChart summary={summary} />);
    expect(screen.getByTestId('trend-headline')).toHaveTextContent('C$••••');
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
