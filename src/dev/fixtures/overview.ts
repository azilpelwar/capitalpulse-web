/**
 * Overview preview data on top of the invented portfolio in `portfolio.ts`:
 * today's move per holding (what GET /portfolio sends), and the history's
 * `current` field from the redesign API. Nothing here is real.
 *
 * Scenarios (add `?scenario=` to the preview URL):
 *   sectors          every holding carries a sector (the API does not send one yet)
 *   holdings-error   GET /portfolio fails; the page falls back to analytics data
 *   stale            a few prices are out of date
 *   many             about 190 holdings with a long tail, the same security in several
 *                    accounts, raw keys, missing account types and unknown cost
 *                    (`manyHoldings.ts`; also works on the Holdings preview)
 */
import type { NetWorthHistory } from '@/types/analytics';
import type { Holding, PortfolioResponse } from '@/types/portfolio';
import { json, type FixtureRequest } from '@/dev/fixtureFetch';
import { noise } from '@/dev/fixtures/dates';
import { analyticsFixture, HOLDINGS, portfolioFixture, SUMMARY } from '@/dev/fixtures/portfolio';
import { samplePriceKey } from '@/dev/fixtures/sparklines';

type PreviewHolding = Holding & { dayChange: number; dayChangePercent: number; sector?: string | null };

const round = (n: number) => Math.round(n * 100) / 100;

/** Invented sector per sample holding, by position in HOLDINGS; the last ones have none. */
const SAMPLE_SECTORS: readonly (string | null)[] = [
  'Technology',
  'Funds',
  'Financials',
  'Energy',
  'Health Care',
  'Consumer Staples',
  'Industrials',
  'Real Estate',
  'Bonds',
  'Technology',
  'Financials',
  null,
  null,
];

function withToday(holding: Holding, index: number, sectors: boolean): PreviewHolding {
  // Between about -3.6% and +3.6%, the same on every load.
  const percent = round((noise(index, 7) - 0.46) * 7.8);
  const value = holding.currentValue ?? 0;
  return {
    ...holding,
    dayChange: round(value - value / (1 + percent / 100)),
    dayChangePercent: percent,
    priceKey: samplePriceKey(holding),
    ...(sectors ? { sector: SAMPLE_SECTORS[index] ?? null } : {}),
  };
}

/** GET /portfolio */
export function overviewPortfolioFixture(request: FixtureRequest): PortfolioResponse | Response {
  if (request.scenario === 'holdings-error') return json({ message: 'Sample failure' }, 500);
  if (request.scenario === 'empty') return portfolioFixture(request);
  const sectors = request.scenario === 'sectors';
  return {
    success: true,
    data: HOLDINGS.map((holding, index) => withToday(holding, index, sectors)),
    timestamp: new Date().toISOString(),
  };
}

/** GET /analytics?action=... */
export function overviewAnalyticsFixture(request: FixtureRequest): unknown {
  const base = analyticsFixture(request);
  const action = request.url.searchParams.get('action');
  if (action === 'history') {
    const history = base as NetWorthHistory;
    const last = history.points[history.points.length - 1];
    return { ...history, current: last ? { date: last.date, value: last.value } : null };
  }
  if (action === 'summary' && request.scenario === 'stale') {
    return { ...SUMMARY, stalePriceCount: 3, lastSync: { status: 'failed', finishedAt: SUMMARY.lastSync?.finishedAt ?? null } };
  }
  return base;
}
