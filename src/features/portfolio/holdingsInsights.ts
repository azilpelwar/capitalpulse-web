/**
 * Rule-based insights for the Holdings page. Pure: holdings rows in, facts
 * out. No model is called; `holdingsInsightCards.tsx` turns each fact into a
 * sentence with the masking formatters.
 *
 * Every fact has a stable `id` (what "Dismiss" remembers) and a `kind` (what
 * "Don't show this kind again" remembers). The id changes only when the fact
 * itself changes, e.g. another holding drops below cost.
 */
import { normKey, rowLot, type HoldingRow } from '@/features/portfolio/holdingsModel';
import { concentrationOf, holdingsDown } from '@/lib/portfolio/portfolioStats';

/** One holding is this much of everything, or more. */
export const CONCENTRATION_PERCENT = 15;
/** This much of everything sits in one currency other than the display currency. */
export const CURRENCY_EXPOSURE_PERCENT = 50;

export type HoldingsInsightFact =
  | {
      kind: 'holdings_multi_account';
      id: string;
      symbol: string;
      accounts: string[];
      valueBase: number;
      share: number;
    }
  | {
      kind: 'holdings_below_cost';
      id: string;
      /** How many holdings (rows) are that far below cost: the "Down more than 10%" quick look. */
      count: number;
      /** Their securities, worst first, each symbol once. */
      items: { symbol: string; gainPercent: number }[];
      lossBase: number;
    }
  | {
      kind: 'holdings_concentration';
      id: string;
      symbol: string;
      share: number;
      valueBase: number;
      topFiveShare: number;
    }
  | {
      kind: 'holdings_unclassified';
      id: string;
      count: number;
      valueBase: number;
      share: number;
    }
  | {
      kind: 'holdings_currency_exposure';
      id: string;
      currency: string;
      share: number;
      valueBase: number;
    };

/** Ids go to POST /insights/preferences: letters, digits and `_ - . :`, at most 160 characters. */
export function insightId(kind: string, ...parts: (string | number)[]): string {
  const clean = parts.map((part) => String(part).replace(/[^A-Za-z0-9_.-]/g, '_')).join('.');
  return `${kind}:${clean}`.slice(0, 160);
}

interface Merged {
  symbol: string;
  valueBase: number;
  costBase: number;
  share: number;
  accounts: string[];
}

/** One entry per symbol, adding up its positions across accounts. */
function mergeBySymbol(rows: readonly HoldingRow[]): Merged[] {
  const map = new Map<string, Merged>();
  for (const row of rows) {
    const key = normKey(row.symbol);
    if (!key) continue;
    const entry = map.get(key) ?? { symbol: row.symbol, valueBase: 0, costBase: 0, share: 0, accounts: [] };
    entry.valueBase += row.valueBase;
    entry.costBase += row.costBase ?? 0;
    entry.share += row.share;
    if (!entry.accounts.includes(row.account.label)) entry.accounts.push(row.account.label);
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => b.valueBase - a.valueBase || a.symbol.localeCompare(b.symbol));
}

/**
 * Facts about ALL holdings (not the filtered view), most useful first.
 * `displayCurrency` is only used to skip "most of it is in <your own currency>".
 */
export function buildHoldingsInsights(
  rows: readonly HoldingRow[],
  displayCurrency: string,
): HoldingsInsightFact[] {
  if (rows.length === 0) return [];
  const facts: HoldingsInsightFact[] = [];
  const merged = mergeBySymbol(rows);
  const total = rows.reduce((sum, row) => sum + row.valueBase, 0);

  // 1. The same security in more than one account (largest such position).
  const multi = merged.filter((entry) => entry.accounts.length > 1);
  if (multi[0]) {
    facts.push({
      kind: 'holdings_multi_account',
      id: insightId('holdings_multi_account', multi[0].symbol),
      symbol: multi[0].symbol,
      accounts: multi[0].accounts,
      valueBase: multi[0].valueBase,
      share: multi[0].share,
    });
  }

  // 2. Holdings well below cost. Counted by the shared portfolio numbers, so
  // the count is the one the Overview and the quick look show.
  const lots = rows.map(rowLot);
  const down = holdingsDown(lots);
  if (down.count > 0) {
    const worst = new Map<string, number>();
    for (const item of down.items) if (!worst.has(item.symbol)) worst.set(item.symbol, item.gainPercent);
    facts.push({
      kind: 'holdings_below_cost',
      id: insightId('holdings_below_cost', ...[...down.symbols].sort()),
      count: down.count,
      items: [...worst].map(([symbol, gainPercent]) => ({ symbol, gainPercent })),
      lossBase: down.shortfall,
    });
  }

  // 3. One security is a large part of everything (shared numbers again).
  const concentration = concentrationOf(lots);
  const top = concentration.largest;
  if (top && concentration.securities > 1 && top.share >= CONCENTRATION_PERCENT) {
    facts.push({
      kind: 'holdings_concentration',
      id: insightId('holdings_concentration', top.symbol),
      symbol: top.symbol,
      share: top.share,
      valueBase: top.value,
      topFiveShare: concentration.topShare,
    });
  }

  // 4. Some holdings have a sector and some do not.
  const unclassified = rows.filter((row) => row.sector === null);
  if (unclassified.length > 0 && unclassified.length < rows.length) {
    const valueBase = unclassified.reduce((sum, row) => sum + row.valueBase, 0);
    facts.push({
      kind: 'holdings_unclassified',
      id: insightId('holdings_unclassified', unclassified.length),
      count: unclassified.length,
      valueBase,
      share: total > 0 ? (valueBase / total) * 100 : 0,
    });
  }

  // 5. Most of the money is in a currency other than the display currency.
  const byCurrency = new Map<string, number>();
  for (const row of rows) byCurrency.set(row.currency, (byCurrency.get(row.currency) ?? 0) + row.valueBase);
  const [currency, valueBase] = [...byCurrency].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  const share = total > 0 ? (valueBase / total) * 100 : 0;
  if (currency && currency !== displayCurrency.toUpperCase() && share >= CURRENCY_EXPOSURE_PERCENT) {
    facts.push({
      kind: 'holdings_currency_exposure',
      id: insightId('holdings_currency_exposure', currency),
      currency,
      share,
      valueBase,
    });
  }

  return facts;
}
