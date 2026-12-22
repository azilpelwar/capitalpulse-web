import { useEffect, useMemo, useState } from 'react';
import { getSmartInsights, type FactPack, type SmartInsight } from '@/services/smartInsights';

/** Answers kept for this visit: the same facts are not sent twice, and a page shows its last answer at once. */
const byPack = new Map<string, SmartInsight[]>();
const lastOfPage = new Map<string, SmartInsight[]>();
const inFlight = new Map<string, Promise<SmartInsight[]>>();

/** Tests start from an empty cache. */
export function resetSmartInsightsCache(): void {
  byPack.clear();
  lastOfPage.clear();
  inFlight.clear();
}

const NONE: SmartInsight[] = [];
/** Fewer facts than this and the rules say it all (the backend applies the same floor). */
const MIN_ITEMS = 2;

/**
 * AI-written insights for a page's facts. Returns [] until an answer is
 * there, when there is none, and on any failure, so the page always has its
 * rule insights to show.
 *
 * `pack` null: the page is not ready (or shows a view its facts do not
 * describe); the last answer of that page, if any, is kept.
 */
export function useSmartInsights(page: string, pack: FactPack | null): SmartInsight[] {
  const key = useMemo(() => (pack && pack.items.length >= MIN_ITEMS ? JSON.stringify(pack) : null), [pack]);
  const [, setVersion] = useState(0);

  useEffect(() => {
    if (!key || !pack || byPack.has(key)) return;
    let active = true;
    let request = inFlight.get(key);
    if (!request) {
      request = getSmartInsights(pack)
        .then((response) => response.insights)
        .catch(() => NONE)
        .finally(() => inFlight.delete(key));
      inFlight.set(key, request);
    }
    void request.then((insights) => {
      byPack.set(key, insights);
      lastOfPage.set(pack.page, insights);
      if (active) setVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
    // `pack` is described by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (key ? byPack.get(key) : undefined) ?? lastOfPage.get(page) ?? NONE;
}
