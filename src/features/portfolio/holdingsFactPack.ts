import { buildPortfolioFactPack, type PortfolioEntry } from '@/features/insights/portfolioFacts';
import { fact, factIdPart, factItem, volatile } from '@/features/insights/smartInsights';
import type { FactPack } from '@/services/smartInsights';
import { normKey, type HoldingRow } from '@/features/portfolio/holdingsModel';

const TOP_GROUPS = 6;

/**
 * Facts for the AI wording of "What stands out": the rules that fired, the
 * holdings merged per security, and how the money is spread over accounts and
 * kinds of account. Amounts are in the display currency.
 */
export function buildHoldingsFactPack(
  rows: readonly HoldingRow[],
  ruleFacts: readonly { id: string; kind: string }[],
  currency: string,
): FactPack | null {
  const bySymbol = new Map<string, PortfolioEntry & { cost: number; costKnown: boolean; day: number; dayKnown: boolean }>();
  for (const row of rows) {
    const key = normKey(row.symbol);
    if (!key) continue;
    const entry =
      bySymbol.get(key) ??
      {
        key,
        title: row.title,
        name: row.subtitle ?? row.name,
        currency: row.currency,
        value: 0,
        share: 0,
        gain: null,
        gainPercent: null,
        dayChange: null,
        dayPercent: null,
        sector: row.sector,
        accounts: [],
        units: null,
        cost: 0,
        costKnown: false,
        day: 0,
        dayKnown: false,
      };
    entry.value += row.valueBase;
    entry.share += row.share;
    if (row.costBase !== null && row.gainBase !== null) {
      entry.cost += row.costBase;
      entry.gain = (entry.gain ?? 0) + row.gainBase;
      entry.costKnown = true;
    }
    if (row.dayChangeBase !== null) {
      entry.day += row.dayChangeBase;
      entry.dayKnown = true;
    }
    if (!entry.accounts.includes(row.account.label)) entry.accounts.push(row.account.label);
    const shares = row.holding.shares;
    if (typeof shares === 'number' && Number.isFinite(shares)) entry.units = (entry.units ?? 0) + shares;
    bySymbol.set(key, entry);
  }
  const entries: PortfolioEntry[] = [...bySymbol.values()].map(({ cost, costKnown, day, dayKnown, ...entry }) => {
    const before = entry.value - day;
    return {
      ...entry,
      gainPercent: costKnown && cost > 0 && entry.gain !== null ? (entry.gain / cost) * 100 : null,
      dayChange: dayKnown ? day : null,
      dayPercent: dayKnown && before > 0 ? (day / before) * 100 : null,
    };
  });

  const pack = buildPortfolioFactPack({ page: 'holdings', currency, ruleFacts, entries });
  if (!pack) return null;

  const total = rows.reduce((sum, row) => sum + row.valueBase, 0);
  const spread = (kind: string, note: string, label: string, keyOf: (row: HoldingRow) => string | null) => {
    const map = new Map<string, { value: number; count: number }>();
    for (const row of rows) {
      const key = keyOf(row);
      if (!key) continue;
      const group = map.get(key) ?? { value: 0, count: 0 };
      group.value += row.valueBase;
      group.count += 1;
      map.set(key, group);
    }
    if (map.size < 2) return;
    const largest = [...map.entries()].sort((a, b) => b[1].value - a[1].value || a[0].localeCompare(b[0])).slice(0, TOP_GROUPS);
    for (const [key, group] of largest) {
      pack.items.push(
        factItem(`${kind}:${factIdPart(key)}`, kind, note, [
          fact.text(label, key),
          volatile(fact.money('value', group.value, currency)),
          volatile(fact.percent('share of all investments', total > 0 ? (group.value / total) * 100 : null)),
          fact.count('holdings', group.count),
        ]),
      );
    }
  };
  spread('account_share', 'one account', 'account', (row) => row.account.label);
  spread('account_type_share', 'one kind of account', 'kind of account', (row) => row.accountType?.label ?? null);
  return pack;
}
