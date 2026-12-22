import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { portfolioService } from '@/services/portfolio';
import {
  NO_LINE_REASON,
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
    expect(sparklineOf(RESPONSE, 'sec_1')).toEqual({ status: 'ready', closes: [10, 11], currency: 'CAD', days: 30 });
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
    expect(getSparklines).toHaveBeenCalledWith(30);

    // Another page, a moment later: still the same answer, no new request.
    const { result } = renderHook(() => usePortfolioSparklines());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.available).toBe(true);
    expect(getSparklines).toHaveBeenCalledTimes(1);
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
