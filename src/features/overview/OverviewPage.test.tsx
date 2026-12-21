import { describe, expect, it, vi, beforeEach } from 'vitest';
import { StrictMode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import OverviewPage from '@/features/overview/OverviewPage';
import type { AnalyticsBundle } from '@/types/analytics';

const fetchAllAnalytics = vi.fn();
const navigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
}));

vi.mock('@/services/analytics', () => ({
  fetchAllAnalytics: (...args: unknown[]) => fetchAllAnalytics(...args),
}));

vi.mock('@/features/overview/components/SummaryStatsCards', () => ({
  default: () => <div data-testid="summary-stats" />,
}));
vi.mock('@/features/overview/components/NetWorthTrendChart', () => ({
  default: () => <div data-testid="net-worth-trend" />,
  NET_WORTH_CHART_HEIGHT: 280,
}));
vi.mock('@/features/overview/components/AllocationCharts', () => ({
  default: () => <div data-testid="allocation" />,
}));
vi.mock('@/features/overview/components/PerformanceCharts', () => ({
  default: () => <div data-testid="performance" />,
}));
vi.mock('@/features/overview/components/TopHoldingsChart', () => ({
  default: () => <div data-testid="top-holdings" />,
}));
vi.mock('@/features/overview/components/ExportButtons', () => ({
  default: () => null,
}));
vi.mock('@/contexts/useCurrency', () => ({
  useCurrency: () => ({ defaultCurrency: 'INR' }),
}));
vi.mock('@/components/ui/CurrencySwitch', () => ({
  default: ({ value }: { value: string }) => <div data-testid="currency-switch">{value}</div>,
}));

const bundle = {
  summary: {},
  allocation: { topHoldings: [] },
  performance: {},
} as unknown as AnalyticsBundle;

describe('OverviewPage', () => {
  beforeEach(() => {
    fetchAllAnalytics.mockReset();
  });

  it('loads analytics on mount and renders the overview sections', async () => {
    fetchAllAnalytics.mockResolvedValue(bundle);

    render(<OverviewPage />);

    expect(screen.getByText('Overview')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('summary-stats')).toBeInTheDocument();
    });

    expect(fetchAllAnalytics).toHaveBeenCalledTimes(1);
    expect(fetchAllAnalytics.mock.calls[0]?.[0]).toBeInstanceOf(AbortSignal);
    expect(screen.getByTestId('net-worth-trend')).toBeInTheDocument();
    expect(screen.getByTestId('allocation')).toBeInTheDocument();
    expect(screen.getByTestId('performance')).toBeInTheDocument();
  });

  it('starts the currency switch in the default currency from Settings', async () => {
    fetchAllAnalytics.mockResolvedValue(bundle);

    render(<OverviewPage />);

    expect(screen.getByTestId('currency-switch')).toHaveTextContent('INR');
    await waitFor(() => {
      expect(screen.getByTestId('summary-stats')).toBeInTheDocument();
    });
  });

  it('shows an error alert when analytics fail to load', async () => {
    fetchAllAnalytics.mockRejectedValue(new Error('boom'));

    render(<OverviewPage />);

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

    const { unmount } = render(<OverviewPage />);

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

    render(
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
      expect(screen.getByTestId('summary-stats')).toBeInTheDocument();
    });
    expect(screen.queryByText('No data available')).not.toBeInTheDocument();
  });
});
