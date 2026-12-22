import type { Insight } from '@/design/insights';
import type { PortfolioInsightFact } from '@/features/overview/portfolioInsights';
import { formatMoney, formatShare, formatSignedMoney, formatSignedPercent } from '@/features/overview/overviewFormat';
import { formatDisplayDate } from '@/utils/date';

/**
 * Links into Holdings. The Holdings page reads these query parameters to
 * filter its rows: `q` (search), `sector`, `currency`, `sort`, `look` (a quick look).
 */
export function holdingsHref(params: Record<string, string> = {}): string {
  const query = new URLSearchParams(params).toString();
  return query ? `/portfolio?${query}` : '/portfolio';
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
const whole = (percent: number) => `${Math.round(percent)}%`;

/**
 * Words for one fact. Call it while rendering: the amounts go through the
 * masking formatters, so the text follows "hide amounts".
 */
export function describePortfolioInsight(
  fact: PortfolioInsightFact,
  currency: string,
  /** The headline to print for a symbol (a fund's name rather than its internal code). Default: the symbol. */
  label?: (symbol: string) => string,
): Insight {
  const named = (symbol: string) => label?.(symbol) || symbol;
  const base = { id: fact.id, kind: fact.kind };

  switch (fact.kind) {
    case 'prices_stale': {
      const title =
        fact.staleCount > 0
          ? `Prices are out of date for ${fact.staleCount} ${plural(fact.staleCount, 'holding', 'holdings')}`
          : 'The last price update did not finish';
      const asOf = fact.pricesAsOf ? ` Latest prices are from ${formatDisplayDate(fact.pricesAsOf)}.` : '';
      return {
        ...base,
        title,
        sentence: `Totals on this page use the last price we have for them.${asOf}`,
        icon: 'warning',
        action: { label: 'Check connections', to: '/connections' },
        askAi: 'Some of my holdings have outdated prices. Which ones, and what should I check?',
      };
    }
    case 'holding_concentration':
      return {
        ...base,
        title: `${named(fact.symbol)} is ${whole(fact.share)} of your investments`,
        sentence: `It is worth ${formatMoney(fact.value, currency)}. Your ${fact.topCount} largest holdings together are ${whole(fact.topShare)}.`,
        icon: 'chart',
        action: { label: `See ${named(fact.symbol)}`, to: holdingsHref({ q: fact.symbol }) },
        askAi: `${named(fact.symbol)} is ${whole(fact.share)} of my investments. Is that too concentrated, and what are my options?`,
      };
    case 'top_concentration':
      return {
        ...base,
        title: `Top ${fact.topCount} holdings are ${whole(fact.topShare)} of your investments`,
        sentence: `${named(fact.largestSymbol)} is the largest at ${formatShare(fact.largestShare)}.`,
        icon: 'chart',
        action: { label: 'See largest holdings', to: holdingsHref({ sort: 'value-desc' }) },
        askAi: `My top ${fact.topCount} holdings are ${whole(fact.topShare)} of my investments. Is that too concentrated?`,
      };
    case 'sector_concentration':
      return {
        ...base,
        title: `${whole(fact.share)} of your investments are in ${fact.sector}`,
        sentence: `${fact.holdingsCount} ${plural(fact.holdingsCount, 'holding', 'holdings')} worth ${formatMoney(fact.value, currency)} move with that one sector.`,
        icon: 'chart',
        action: { label: `See ${fact.sector} holdings`, to: holdingsHref({ sector: fact.sector }) },
        askAi: `${whole(fact.share)} of my investments are in ${fact.sector}. How exposed am I to that sector?`,
      };
    case 'currency_exposure':
      return {
        ...base,
        title: `${whole(fact.share)} of your investments are in ${fact.currency}`,
        sentence: `A 1% move in ${fact.currency} against ${fact.displayCurrency} changes your total by about ${formatMoney(fact.onePercentMove, currency)}.`,
        icon: 'exchange',
        action: { label: `See ${fact.currency} holdings`, to: holdingsHref({ currency: fact.currency }) },
        askAi: `${whole(fact.share)} of my investments are in ${fact.currency}. How does the exchange rate affect my net worth?`,
      };
    case 'holdings_underwater':
      return {
        ...base,
        title: `${fact.count} ${plural(fact.count, 'holding is', 'holdings are')} down more than ${fact.thresholdPercent}%`,
        sentence: `${fact.count === 1 ? 'It is' : 'Together they are'} ${formatMoney(fact.shortfall, currency)} below what you paid.`,
        icon: 'arrowDown',
        action: fact.onlySymbol
          ? { label: `See ${named(fact.onlySymbol)}`, to: holdingsHref({ q: fact.onlySymbol }) }
          : { label: 'Review them', to: holdingsHref({ look: 'down10' }) },
        askAi: `Which of my holdings are down more than ${fact.thresholdPercent}% from what I paid, and why?`,
      };
    case 'big_mover': {
      const up = fact.percent > 0;
      return {
        ...base,
        title: `${named(fact.symbol)} is ${up ? 'up' : 'down'} ${Math.abs(fact.percent).toFixed(1)}% today`,
        sentence: `That is ${formatSignedMoney(fact.amount, currency)} (${formatSignedPercent(fact.percent)}) on a holding worth ${formatMoney(fact.value, currency)}.`,
        icon: up ? 'arrowUp' : 'arrowDown',
        action: { label: `See ${named(fact.symbol)}`, to: holdingsHref({ q: fact.symbol }) },
        askAi: `Why did ${fact.name ?? fact.symbol} (${fact.symbol}) move ${formatSignedPercent(fact.percent)} today?`,
      };
    }
    case 'sector_unclassified':
      return {
        ...base,
        title: `${fact.count} ${plural(fact.count, 'holding has', 'holdings have')} no sector yet`,
        sentence: `They are ${formatShare(fact.share)} of your investments (${formatMoney(fact.value, currency)}), so the sector split leaves them in one group.`,
        icon: 'filter',
        action: { label: 'See them', to: holdingsHref({ sector: 'Unclassified' }) },
        askAi: 'Some of my holdings have no sector. Which sectors do they belong to?',
      };
  }
}
