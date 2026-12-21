import type { Insight } from '@/design/insights';
import { DOWN_THRESHOLD_PERCENT, type HoldingsFilters } from '@/features/portfolio/holdingsModel';
import type { HoldingsInsightFact } from '@/features/portfolio/holdingsInsights';
import { listWords, percent, wholeMoney } from '@/features/portfolio/holdingsFormat';

interface CardOptions {
  /** Display currency of every `...Base` amount in the facts. */
  currency: string;
  /** Narrow the page to what the insight is about. */
  onShow: (filters: Partial<HoldingsFilters>) => void;
}

/**
 * Facts to insight cards. Sentences are templates filled from the facts; every
 * amount goes through `formatCurrency`, so "hide amounts" masks them (the page
 * re-renders when the setting flips).
 */
export function holdingsInsightCards(
  facts: readonly HoldingsInsightFact[],
  { currency, onShow }: CardOptions,
): Insight[] {
  return facts.map((fact): Insight => {
    switch (fact.kind) {
      case 'holdings_multi_account':
        return {
          id: fact.id,
          kind: fact.kind,
          icon: 'brokers',
          title: `You hold ${fact.symbol} in ${fact.accounts.length} accounts`,
          sentence: (
            <>
              {listWords(fact.accounts)}. Together it is worth {wholeMoney(fact.valueBase, currency)},{' '}
              {percent(fact.share)} of everything.
            </>
          ),
          action: { label: `Show ${fact.symbol}`, onClick: () => onShow({ look: 'multi', q: fact.symbol }) },
          askAi: `I hold ${fact.symbol} in ${fact.accounts.length} accounts. Is there a reason to keep it in one?`,
        };
      case 'holdings_below_cost': {
        const shown = fact.items.slice(0, 3);
        const names = listWords(shown.map((item) => item.symbol));
        const one = fact.items.length === 1;
        return {
          id: fact.id,
          kind: fact.kind,
          icon: 'arrowDown',
          title:
            fact.items.length > 3
              ? `${fact.items.length} holdings are more than ${DOWN_THRESHOLD_PERCENT}% below cost`
              : `${names} ${one ? 'is' : 'are'} more than ${DOWN_THRESHOLD_PERCENT}% below cost`,
          sentence: (
            <>
              {fact.items.length > 3 ? `The largest drops are ${names}: down ` : 'Down '}
              {listWords(shown.map((item) => percent(Math.abs(item.gainPercent))))}.{' '}
              {one ? 'That is' : 'Together that is'} {wholeMoney(fact.lossBase, currency)} under what you paid.
            </>
          ),
          action: { label: 'Show these', onClick: () => onShow({ look: 'down10' }) },
          askAi: `Which of my holdings are more than ${DOWN_THRESHOLD_PERCENT}% below what I paid, and what are my options?`,
        };
      }
      case 'holdings_concentration':
        return {
          id: fact.id,
          kind: fact.kind,
          icon: 'chart',
          title: `${fact.symbol} is ${percent(fact.share)} of your holdings`,
          sentence: (
            <>
              It is worth {wholeMoney(fact.valueBase, currency)}. Your five largest positions make up{' '}
              {percent(fact.topFiveShare)}.
            </>
          ),
          action: { label: 'Show large positions', onClick: () => onShow({ look: 'over5' }) },
          askAi: `${fact.symbol} is ${percent(fact.share)} of my holdings. Is that too concentrated?`,
        };
      case 'holdings_unclassified':
        return {
          id: fact.id,
          kind: fact.kind,
          icon: 'filter',
          title: `${fact.count} ${fact.count === 1 ? 'holding has' : 'holdings have'} no sector yet`,
          sentence: (
            <>
              {fact.count === 1 ? 'It shows' : 'They show'} as Unclassified in the sector split:{' '}
              {wholeMoney(fact.valueBase, currency)}, {percent(fact.share)} of everything.
            </>
          ),
          action: { label: 'Show these', onClick: () => onShow({ look: 'nosector' }) },
        };
      case 'holdings_currency_exposure':
        return {
          id: fact.id,
          kind: fact.kind,
          icon: 'exchange',
          title: `${percent(fact.share, 0)} of your holdings are in ${fact.currency}`,
          sentence: (
            <>
              That part is worth {wholeMoney(fact.valueBase, currency)} at the current exchange rate, so its{' '}
              {currency} value moves with the rate as well as with prices.
            </>
          ),
          action: { label: `Show ${fact.currency} holdings`, onClick: () => onShow({ currency: fact.currency }) },
          askAi: `${percent(fact.share, 0)} of my holdings are in ${fact.currency}. How does the exchange rate affect me?`,
        };
    }
  });
}
