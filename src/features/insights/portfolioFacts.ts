/**
 * The fact pack of the investment pages (Overview "Worth a look", Holdings
 * "What stands out"): the rules that fired plus background the model may use
 * to explain them. Pure, and nothing names a holding, sector, currency or
 * account type: it is all taken from the data.
 */
import { fact, factIdPart, factItem, kindNote, valuesFromFact } from '@/features/insights/smartInsights';
import type { FactItem, FactPack } from '@/services/smartInsights';

/** One security, already merged across accounts, amounts in the display currency. */
export interface PortfolioEntry {
  key: string;
  /** What the page prints for it (ticker, or a fund's name). */
  title: string;
  name: string | null;
  currency: string;
  value: number;
  share: number;
  gain: number | null;
  gainPercent: number | null;
  dayChange: number | null;
  dayPercent: number | null;
  sector: string | null;
  accounts: string[];
}

const TOP_HOLDINGS = 10;
const TOP_GROUPS = 6;
const MAX_RULES = 12;

function groups(entries: readonly PortfolioEntry[], keyOf: (entry: PortfolioEntry) => string | null) {
  const total = entries.reduce((sum, entry) => sum + Math.max(0, entry.value), 0);
  const map = new Map<string, { value: number; count: number }>();
  for (const entry of entries) {
    const key = keyOf(entry);
    if (!key) continue;
    const group = map.get(key) ?? { value: 0, count: 0 };
    group.value += Math.max(0, entry.value);
    group.count += 1;
    map.set(key, group);
  }
  return [...map.entries()]
    .map(([key, group]) => ({ key, ...group, share: total > 0 ? (group.value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key))
    .slice(0, TOP_GROUPS);
}

export function buildPortfolioFactPack(input: {
  page: string;
  currency: string;
  /** The page's rule facts: objects with `id`, `kind` and typed fields. */
  ruleFacts: readonly { id: string; kind: string }[];
  entries: readonly PortfolioEntry[];
}): FactPack | null {
  const { page, currency, ruleFacts, entries } = input;
  if (entries.length === 0) return null;
  const items: FactItem[] = [];

  for (const rule of ruleFacts.slice(0, MAX_RULES)) {
    items.push(
      factItem(rule.id, rule.kind, kindNote(rule.kind), valuesFromFact(rule as unknown as Record<string, unknown>, currency), true),
    );
  }

  const total = entries.reduce((sum, entry) => sum + entry.value, 0);
  const withGain = entries.filter((entry) => entry.gain !== null);
  const withDay = entries.filter((entry) => entry.dayChange !== null);
  items.push(
    factItem('portfolio:total', 'portfolio_total', 'all investments together', [
      fact.money('total value', total, currency),
      fact.count('different securities', entries.length),
      withGain.length > 0 ? fact.money('gain over what was paid (holdings with a known cost)', withGain.reduce((sum, entry) => sum + (entry.gain ?? 0), 0), currency) : null,
      withDay.length > 0 ? fact.money('change today', withDay.reduce((sum, entry) => sum + (entry.dayChange ?? 0), 0), currency) : null,
    ]),
  );

  const largest = [...entries].sort((a, b) => b.value - a.value || a.key.localeCompare(b.key)).slice(0, TOP_HOLDINGS);
  for (const entry of largest) {
    items.push(
      factItem(`holding:${factIdPart(entry.key)}`, 'holding', 'one of the largest holdings', [
        fact.text('name', entry.title),
        entry.name && entry.name !== entry.title ? fact.text('full name', entry.name) : null,
        fact.money('value', entry.value, currency),
        fact.percent('share of all investments', entry.share),
        fact.money('gain over what was paid', entry.gain, currency),
        fact.percent('gain over what was paid, in percent', entry.gainPercent),
        fact.percent('move today', entry.dayPercent),
        fact.text('sector', entry.sector),
        fact.text('held in currency', entry.currency),
        fact.count('accounts it is held in', entry.accounts.length),
      ]),
    );
  }

  for (const group of groups(entries, (entry) => entry.sector)) {
    items.push(
      factItem(`sector:${factIdPart(group.key)}`, 'sector_share', 'a sector', [
        fact.text('sector', group.key),
        fact.percent('share of all investments', group.share),
        fact.money('value', group.value, currency),
        fact.count('holdings', group.count),
      ]),
    );
  }
  for (const group of groups(entries, (entry) => entry.currency)) {
    items.push(
      factItem(`currency:${factIdPart(group.key)}`, 'currency_share', `money held in one currency, valued in ${currency}`, [
        fact.text('currency', group.key),
        fact.percent('share of all investments', group.share),
        fact.money('value', group.value, currency),
        fact.count('holdings', group.count),
      ]),
    );
  }

  return { page, topic: 'investments', currency, items };
}
