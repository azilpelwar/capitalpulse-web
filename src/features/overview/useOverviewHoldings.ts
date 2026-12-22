import { useCallback, useEffect, useRef, useState } from 'react';
import { portfolioService } from '@/services/portfolio';
import type { OverviewHolding } from '@/features/overview/overviewModel';

export type HoldingsStatus = 'loading' | 'ready' | 'error';

export interface OverviewHoldings {
  status: HoldingsStatus;
  holdings: OverviewHolding[];
  reload: () => void;
}

/**
 * Holdings for the map, movers and insights: logos, today's move, where each
 * one is held. A secondary request: when it fails the page keeps working from
 * the analytics data alone.
 */
export function useOverviewHoldings(): OverviewHoldings {
  const [state, setState] = useState<{ status: HoldingsStatus; holdings: OverviewHolding[] }>({
    status: 'loading',
    holdings: [],
  });
  const latest = useRef(0);

  const load = useCallback(() => {
    const request = ++latest.current;
    portfolioService
      .getPortfolio()
      .then((response) => {
        if (request !== latest.current) return;
        if (!response || !Array.isArray(response.data)) {
          setState({ status: 'error', holdings: [] });
          return;
        }
        setState({ status: 'ready', holdings: response.success === false ? [] : response.data });
      })
      .catch((error: unknown) => {
        if (request !== latest.current) return;
        console.error('Failed to load holdings for the overview:', error);
        setState({ status: 'error', holdings: [] });
      });
  }, []);

  useEffect(() => {
    load();
    return () => {
      // Ignore a response that lands after unmount.
      latest.current += 1;
    };
  }, [load]);

  return { ...state, reload: load };
}
