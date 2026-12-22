import { useEffect, useMemo, useState } from 'react';
import { NO_SMART_ANSWER, type SmartAnswer } from '@/features/insights/smartInsights';
import { getSmartInsights, type FactPack, type SmartInsightsResponse } from '@/services/smartInsights';

/** Answers kept for this visit: the same facts are not sent twice, and a page shows its last answer at once. */
const byPack = new Map<string, SmartAnswer>();
const lastOfPage = new Map<string, SmartAnswer>();
const inFlight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

/** Tests start from an empty cache. */
export function resetSmartInsightsCache(): void {
  byPack.clear();
  lastOfPage.clear();
  inFlight.clear();
}

/** Fewer facts than this and the rules say it all (the backend applies the same floor). */
const MIN_ITEMS = 2;

function toAnswer(response: SmartInsightsResponse): SmartAnswer {
  return {
    insights: response.insights,
    // 'ready' is for exactly these facts; 'stale' was written earlier, for other numbers.
    writtenAt: response.status === 'stale' && response.insights.length > 0 ? response.generatedAt : null,
  };
}

function keep(key: string, page: string, answer: SmartAnswer): void {
  byPack.set(key, answer);
  // A page that had insights keeps them when a later answer has none to offer.
  if (answer.insights.length > 0 || !lastOfPage.has(page)) lastOfPage.set(page, answer);
  listeners.forEach((listener) => listener());
}

/**
 * Two steps, so a page never waits for a model:
 *   1. ask for what the server has saved (answers at once);
 *   2. only when the server says new insights are due, ask for them and swap
 *      them in when they arrive. Until then the saved ones stay on screen.
 */
async function load(key: string, pack: FactPack): Promise<void> {
  const saved = await getSmartInsights(pack, { savedOnly: true });
  keep(key, pack.page, toAnswer(saved));
  if (!saved.refreshDue) return;
  const fresh = await getSmartInsights(pack);
  // No new answer (budget, a failed call): what was saved stays.
  if (fresh.status !== 'none') keep(key, pack.page, toAnswer(fresh));
}

/**
 * AI-written insights for a page's facts. Empty until an answer is there,
 * when there is none, and on any failure, so the page always has its rule
 * insights to show.
 *
 * `pack` null: the page is not ready (or shows a view its facts do not
 * describe); the last answer of that page, if any, is kept.
 */
export function useSmartInsights(page: string, pack: FactPack | null): SmartAnswer {
  const key = useMemo(() => (pack && pack.items.length >= MIN_ITEMS ? JSON.stringify(pack) : null), [pack]);
  const [, setVersion] = useState(0);

  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!key || !pack || byPack.has(key) || inFlight.has(key)) return;
    const request = load(key, pack)
      .catch(() => {
        if (!byPack.has(key)) keep(key, pack.page, NO_SMART_ANSWER);
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, request);
    // `pack` is described by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (key ? byPack.get(key) : undefined) ?? lastOfPage.get(page) ?? NO_SMART_ANSWER;
}
