import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/client')>();
  return {
    ...actual,
    getApiUrl: (endpoint: string) => `https://api.example.com${endpoint}`,
  };
});

import { fetchChart } from '@/services/chart';
import { ChatApiError } from '@/services/chat';
import { netWorthChart } from '@/features/chat/mocks/fixtures';

describe('fetchChart', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds a query string and omits undefined fields', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(
        'https://api.example.com/chart?kind=net_worth&range=1M',
      );
      return new Response(JSON.stringify({ chart: netWorthChart }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    await fetchChart(
      { kind: 'net_worth', range: '1M' },
      { fetchImpl, getToken: async () => 'tok' },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('includes symbol and groupBy when present', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get('kind')).toBe('allocation');
      expect(url.searchParams.get('symbol')).toBeNull();
      expect(url.searchParams.get('groupBy')).toBe('sector');
      return new Response(JSON.stringify({ chart: netWorthChart }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    await fetchChart(
      { kind: 'allocation', groupBy: 'sector' },
      { fetchImpl, getToken: async () => 'tok' },
    );
  });

  it('sends the spending chart parameters and the time zone', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(Object.fromEntries(url.searchParams)).toEqual({
        kind: 'spending_by_merchant',
        period: 'custom',
        from: '2026-11-01',
        to: '2026-11-30',
        category: 'c_pets',
        merchant: 'vet',
        tz: 'America/Toronto',
        months: '6',
      });
      return new Response(JSON.stringify({ chart: netWorthChart }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    await fetchChart(
      {
        kind: 'spending_by_merchant',
        period: 'custom',
        from: '2026-11-01',
        to: '2026-11-30',
        category: 'c_pets',
        merchant: 'vet',
        months: 6,
        tz: 'America/Toronto',
      },
      { fetchImpl, getToken: async () => 'tok' },
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('sends Authorization via getToken', async () => {
    const fetchImpl = vi.fn(async (_input, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get('Authorization')).toBe('Bearer chart-token');
      return new Response(JSON.stringify({ chart: netWorthChart }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const chart = await fetchChart(
      { kind: 'net_worth' },
      { fetchImpl, getToken: async () => 'chart-token' },
    );
    expect(chart.chartId).toBe(netWorthChart.chartId);
  });

  it('returns the chart payload on 200', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ chart: netWorthChart }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    const chart = await fetchChart(
      { kind: 'net_worth', range: '3M' },
      { fetchImpl, getToken: async () => 'tok' },
    );
    expect(chart).toEqual(netWorthChart);
  });

  it('normalises a malformed chart object from GET /chart', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            chart: {
              chartId: 'partial',
              kind: 'net_worth',
              type: 'line',
              title: 'Partial',
              range: '1M',
              defaultCurrency: 'USD',
              valueFormat: 'currency',
              asOf: '2026-10-01',
              series: {
                USD: [
                  { x: '2026-10-01', y: 'nope' },
                  { x: '2026-10-02', y: null },
                  { x: '2026-10-03', y: 42 },
                ],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    );

    const chart = await fetchChart(
      { kind: 'net_worth', range: '1M' },
      { fetchImpl, getToken: async () => 'tok' },
    );
    expect(chart.series.USD).toEqual([{ x: '2026-10-03', y: 42 }]);
    expect(chart.rangeOptions).toEqual([]);
    expect(chart.params).toEqual({});
    expect(chart.footnotes).toEqual([]);
  });

  it('throws ChatApiError on 400 INVALID_INPUT', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'INVALID_INPUT', message: 'Bad range' },
            requestId: 'req-1',
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
    );

    await expect(
      fetchChart({ kind: 'net_worth', range: 'nope' }, {
        fetchImpl,
        getToken: async () => 'tok',
      }),
    ).rejects.toMatchObject({
      name: 'ChatApiError',
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Bad range',
      requestId: 'req-1',
    } satisfies Partial<ChatApiError>);
  });

  it('throws ChatApiError on 404 UNKNOWN_SYMBOL', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'UNKNOWN_SYMBOL', message: 'Unknown symbol ACME' },
            requestId: 'req-2',
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        ),
    );

    await expect(
      fetchChart(
        { kind: 'holding_price', symbol: 'ACME', range: '1M' },
        { fetchImpl, getToken: async () => 'tok' },
      ),
    ).rejects.toMatchObject({
      status: 404,
      code: 'UNKNOWN_SYMBOL',
      message: 'Unknown symbol ACME',
    });
  });

  it('uses UNKNOWN for non-JSON 500 bodies', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response('boom', {
          status: 500,
          statusText: 'Internal Server Error',
          headers: { 'Content-Type': 'text/plain' },
        }),
    );

    await expect(
      fetchChart({ kind: 'net_worth' }, { fetchImpl, getToken: async () => 'tok' }),
    ).rejects.toMatchObject({
      status: 500,
      code: 'UNKNOWN',
    });
  });

  it('throws ChatApiError UNAUTHORIZED when getToken returns null without fetching', async () => {
    const fetchImpl = vi.fn();

    await expect(
      fetchChart(
        { kind: 'net_worth', range: '1M' },
        { fetchImpl, getToken: async () => null },
      ),
    ).rejects.toMatchObject({
      name: 'ChatApiError',
      status: 401,
      code: 'UNAUTHORIZED',
    } satisfies Partial<ChatApiError>);

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('throws INVALID_RESPONSE when chart is missing', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    await expect(
      fetchChart({ kind: 'net_worth' }, { fetchImpl, getToken: async () => 'tok' }),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('rethrows network errors', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(
      fetchChart({ kind: 'net_worth' }, { fetchImpl, getToken: async () => 'tok' }),
    ).rejects.toBeInstanceOf(TypeError);
  });

  it('throws AbortError when aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = vi.fn();

    await expect(
      fetchChart(
        { kind: 'net_worth' },
        { fetchImpl, getToken: async () => 'tok', signal: controller.signal },
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
