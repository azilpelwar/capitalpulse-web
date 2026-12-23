import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { portfolioService } from '@/services/portfolio';
import {
  coveredDays,
  NO_LINE_REASON,
  periodLabel,
  resetSparklinesCache,
  sparklineOf,
  usePortfolioSparklines,
} from '@/hooks/usePortfolioSparklines';
import type { SparklinesResponse } from '@/types/portfolio';

vi.mock('@/services/portfolio', () => ({ portfolioService: { getSparklines: vi.fn() } }));
const getSparklines = vi.mocked(portfolioService.getSparklines);

const RESPONSE: SparklinesResponse = {
  days: 30,
  series: {
    sec_1: { currency: 'CAD', points: [{ date: '2026-01-01', close: 10 }, { date: '2026-01-02', close: 11 }] },
    sec_one_point: { currency: 'CAD', points: [{ date: '2026-01-02', close: 11 }] },
  },
  unavailable: { sec_2: 'no_prices' },
};

beforeEach(() => {
  resetSparklinesCache();
  getSparklines.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('sparklineOf', () => {
  it('finds the series of a holding by its priceKey', () => {
    expect(sparklineOf(RESPONSE, 'sec_1')).toEqual({ status: 'ready', closes: [10, 11], currency: 'CAD', days: 30, period: '30 days', from: '2026-01-01', to: '2026-01-02', dates: ['2026-01-01', '2026-01-02'] });
  });

  it('describes a line by the span its closes really cover', () => {
    const now = Date.parse('2026-12-22T12:00:00Z');
    const year = (first: string): SparklinesResponse => ({
      days: 365,
      interval: 'week',
      series: { sec_1: { currency: 'CAD', points: [{ date: first, close: 10 }, { date: '2026-12-18', close: 11 }] } },
      unavailable: {},
    });
    // A full year: the first weekly point sits a few days inside the window.
    expect(sparklineOf(year('2025-12-26'), 'sec_1', now)).toMatchObject({ period: '1 year', days: 365 });
    expect(sparklineOf(year('2025-12-26'), 'sec_1', now)).not.toHaveProperty('since');
    // Listed (or first recorded) three months ago: its own span, and where it starts.
    expect(sparklineOf(year('2026-09-18'), 'sec_1', now)).toMatchObject({ period: '3 months', since: '2026-09-18' });
    expect(sparklineOf(year('2026-12-01'), 'sec_1', now)).toMatchObject({ period: '22 days', since: '2026-12-01' });
  });

  it('puts a window into words', () => {
    expect(periodLabel(365)).toBe('1 year');
    expect(periodLabel(731)).toBe('2 years');
    expect(periodLabel(180)).toBe('6 months');
    expect(periodLabel(90)).toBe('3 months');
    expect(periodLabel(30)).toBe('30 days');
    expect(coveredDays(undefined, 365)).toBe(365);
    expect(coveredDays('not a date', 365)).toBe(365);
  });

  it('says why a holding has no line', () => {
    expect(sparklineOf(RESPONSE, null)).toEqual({ status: 'none', reason: 'no_history' });
    expect(sparklineOf(RESPONSE, undefined)).toEqual({ status: 'none', reason: 'no_history' });
    expect(sparklineOf(RESPONSE, 'sec_2')).toEqual({ status: 'none', reason: 'no_prices' });
    // One close is not a line; a key the response does not know has nothing yet.
    expect(sparklineOf(RESPONSE, 'sec_one_point')).toEqual({ status: 'none', reason: 'no_prices' });
    expect(sparklineOf(RESPONSE, 'sec_new')).toEqual({ status: 'none', reason: 'no_prices' });
    expect(NO_LINE_REASON.no_history).toBe('No daily price history for this holding');
    expect(NO_LINE_REASON.no_prices).toBe('Prices not available yet');
  });

  it('is loading until the response is in, except for a holding that can never have a line', () => {
    expect(sparklineOf(undefined, 'sec_1')).toEqual({ status: 'loading' });
    expect(sparklineOf(undefined, null)).toEqual({ status: 'none', reason: 'no_history' });
  });
});

describe('usePortfolioSparklines', () => {
  it('makes ONE request however many components ask, and shares the answer', async () => {
    getSparklines.mockResolvedValue(RESPONSE);
    function Row({ priceKey }: { priceKey: string }) {
      const lines = usePortfolioSparklines();
      return <li>{`${priceKey}:${lines.of(priceKey).status}`}</li>;
    }
    render(
      <ul>
        {Array.from({ length: 40 }, (_, index) => (
          <Row key={index} priceKey={index % 2 ? 'sec_1' : 'sec_2'} />
        ))}
      </ul>,
    );
    await waitFor(() => expect(screen.getAllByText('sec_1:ready')).toHaveLength(20));
    expect(screen.getAllByText('sec_2:none')).toHaveLength(20);
    expect(getSparklines).toHaveBeenCalledTimes(1);
    expect(getSparklines).toHaveBeenCalledWith(365);

    // Another page, a moment later: still the same answer, no new request.
    const { result } = renderHook(() => usePortfolioSparklines());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.available).toBe(true);
    expect(getSparklines).toHaveBeenCalledTimes(1);
  });

  it('asks an older server, which refuses a one-year window, for the longest it has', async () => {
    getSparklines.mockImplementation(async (days?: number) => {
      if ((days ?? 0) > 90) throw Object.assign(new Error('Bad Request'), { status: 400 });
      return { ...RESPONSE, days: 90 };
    });
    const { result } = renderHook(() => usePortfolioSparklines());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(getSparklines.mock.calls.map((call) => call[0])).toEqual([365, 90]);
    expect(result.current.available).toBe(true);
    expect(result.current.days).toBe(90);
    expect(result.current.of('sec_1')).toMatchObject({ status: 'ready', period: '3 months' });
  });

  it('reports the lines as unavailable when the endpoint is missing (404) and does not hammer it', async () => {
    getSparklines.mockRejectedValue(new Error('Not Found'));
    const first = renderHook(() => usePortfolioSparklines());
    expect(first.result.current.loading).toBe(true);
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.available).toBe(false);
    const second = renderHook(() => usePortfolioSparklines());
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(second.result.current.available).toBe(false);
    expect(getSparklines).toHaveBeenCalledTimes(1);
  });

  it('treats a body that is not the documented object as unavailable', async () => {
    getSparklines.mockResolvedValue({ success: false } as unknown as SparklinesResponse);
    const { result } = renderHook(() => usePortfolioSparklines());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.available).toBe(false);
  });

  it('makes no request while disabled', async () => {
    getSparklines.mockResolvedValue(RESPONSE);
    const { result, rerender } = renderHook(({ enabled }) => usePortfolioSparklines(enabled), {
      initialProps: { enabled: false },
    });
    expect(result.current.available).toBe(false);
    expect(getSparklines).not.toHaveBeenCalled();
    rerender({ enabled: true });
    await waitFor(() => expect(result.current.of('sec_1').status).toBe('ready'));
    expect(getSparklines).toHaveBeenCalledTimes(1);
  });

  it('asks again once the answer is old', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getSparklines.mockResolvedValue(RESPONSE);
    const first = renderHook(() => usePortfolioSparklines());
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    vi.setSystemTime(Date.now() + 6 * 60 * 1000);
    const later = renderHook(() => usePortfolioSparklines());
    await waitFor(() => expect(later.result.current.loading).toBe(false));
    expect(getSparklines).toHaveBeenCalledTimes(2);
  });
});
