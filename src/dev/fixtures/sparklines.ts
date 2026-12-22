/**
 * `GET /portfolio/sparklines` for the DEV preview: invented daily closes for
 * the securities of the preview portfolio in use.
 *
 *   default            a line for most holdings, one "no prices yet", funds have no key
 *   ?scenario=many     the same for the large portfolio (`manyHoldings.ts`)
 *   ?scenario=plain    404: a server from before the endpoint existed, so the
 *                      pages must simply leave the lines out
 *
 * Nothing here is real: the closes are a deterministic wiggle that ends at the
 * holding's sample price.
 */
import type { Holding, SparklinesResponse } from '@/types/portfolio';
import { json, type FixtureRequest } from '@/dev/fixtureFetch';
import { daysAgo, isoDate, noise } from '@/dev/fixtures/dates';
import { MANY_HOLDINGS, MANY_SCENARIO } from '@/dev/fixtures/manyHoldings';
import { HOLDINGS } from '@/dev/fixtures/portfolio';

const round = (n: number) => Math.round(n * 100) / 100;

/** Sample key of a holding of the small preview portfolio: one per symbol; funds have none. */
export function samplePriceKey(holding: Pick<Holding, 'symbol' | 'assetType'>): string | null {
  if (/fund/i.test(holding.assetType ?? '')) return null;
  const index = HOLDINGS.findIndex((candidate) => candidate.symbol === holding.symbol);
  return index < 0 ? null : `sec_${index + 101}`;
}

/** The last `count` weekdays up to yesterday, oldest first. */
function tradingDays(count: number, windowDays: number): string[] {
  const days: string[] = [];
  for (let back = windowDays; back >= 1; back -= 1) {
    const date = daysAgo(back);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.push(isoDate(date));
  }
  return days.slice(-count);
}

/** The points a server sends for a window: every weekday up to 90 days, one a week (Fridays) beyond. */
function windowDates(windowDays: number): string[] {
  if (windowDays <= 90) return tradingDays(Math.ceil((windowDays * 5) / 7) + 2, windowDays);
  const days: string[] = [];
  for (let back = windowDays; back >= 1; back -= 1) {
    const date = daysAgo(back);
    if (date.getUTCDay() === 5) days.push(isoDate(date));
  }
  return days;
}

/**
 * One series per distinct `priceKey`. Most keys get the whole window; every
 * 9th has nothing stored yet (`no_prices`), every 13th has a single close
 * (not enough for a line) and every 7th starts about a third of the way from
 * the end (a newly listed security), so the fallbacks are on screen too.
 */
export function buildSparklines(
  holdings: readonly { priceKey?: string | null; currentPrice?: number | null; currency: string }[],
  days = 365,
): SparklinesResponse {
  const dates = windowDates(days);
  const response: SparklinesResponse = { days, interval: days > 90 ? 'week' : 'day', series: {}, unavailable: {} };
  let index = 0;
  for (const holding of holdings) {
    const key = holding.priceKey;
    if (!key || key in response.series || key in response.unavailable) continue;
    index += 1;
    if (index % 9 === 4) {
      response.unavailable[key] = 'no_prices';
      continue;
    }
    const last = holding.currentPrice ?? 100;
    // Drift between about -14% and +16% over the window, plus a daily wiggle.
    const drift = (noise(index, 17) - 0.47) * 0.3;
    const wanted =
      index % 13 === 6 ? dates.slice(-1) : index % 7 === 3 ? dates.slice(-Math.max(2, Math.round(dates.length / 3))) : dates;
    const points = wanted.map((date, step) => {
      const progress = wanted.length > 1 ? step / (wanted.length - 1) : 1;
      const wiggle = step === wanted.length - 1 ? 0 : (noise(index * 31 + step, 23) - 0.5) * 0.04;
      return { date, close: round(last * (1 - drift * (1 - progress)) * (1 + wiggle)) };
    });
    response.series[key] = { currency: holding.currency, points };
  }
  return response;
}

/** GET /portfolio/sparklines?days=365 */
export function sparklinesFixture({ scenario, url }: FixtureRequest): SparklinesResponse | Response {
  // An older server has no such route.
  if (scenario === 'plain') return json({ message: 'Not Found' }, 404);
  const days = Number(url.searchParams.get('days') ?? 30);
  // `legacy`: a server from before the one-year lines, which answers 90 days at most.
  const maxDays = scenario === 'legacy' ? 90 : 731;
  if (!Number.isInteger(days) || days < 7 || days > maxDays) {
    return json({ error: { code: 'INVALID_INPUT', message: `days must be a whole number from 7 to ${maxDays}` }, requestId: 'fixture' }, 400);
  }
  if (scenario === 'empty') return { days, interval: days > 90 ? 'week' : 'day', series: {}, unavailable: {} };
  if (scenario === MANY_SCENARIO) return buildSparklines(MANY_HOLDINGS, days);
  return buildSparklines(
    HOLDINGS.map((holding) => ({ ...holding, priceKey: samplePriceKey(holding) })),
    days,
  );
}
