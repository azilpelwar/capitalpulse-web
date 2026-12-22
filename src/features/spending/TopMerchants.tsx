import { useState } from 'react';
import { Logo } from '@/design/Logo';
import { dataColorVar } from '@/design/dataColors';
import type { InstitutionLogoLookup } from '@/features/connections/useInstitutionLogos';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { displayMerchant, formatMoney } from '@/features/spending/format';
import type { PeriodMerchantTotal } from '@/features/spending/periodContract';
import type { CardTotal } from '@/features/spending/spendingView';

const FIRST = 6;

interface TopMerchantsProps {
  merchants: readonly PeriodMerchantTotal[];
  currency: string;
  visuals: CategoryVisuals;
  compareLabel: string;
  /** Filter the purchase list to this merchant. */
  onSelect: (merchant: PeriodMerchantTotal) => void;
}

function merchantChange(row: PeriodMerchantTotal, currency: string, compareLabel: string): string | null {
  if (row.previousTotal === null) return null;
  if (row.previousTotal === 0) return `nothing in ${compareLabel}`;
  const diff = row.total - row.previousTotal;
  if (Math.abs(diff) < 0.5) return `same as ${compareLabel}`;
  return `${formatMoney(Math.abs(diff), currency, { whole: true })} ${diff > 0 ? 'more' : 'less'} than ${compareLabel}`;
}

/** Merchants with the most spend in the period. The bar takes the colour of the merchant's category. */
export function TopMerchants({ merchants, currency, visuals, compareLabel, onSelect }: TopMerchantsProps) {
  const [all, setAll] = useState(false);
  const ranked = merchants.filter((m) => m.total > 0);
  if (ranked.length === 0) {
    return <p className="m-0 text-sm text-cp-muted">No merchants in this period.</p>;
  }
  const max = ranked[0]?.total ?? 0;
  const rows = all ? ranked.slice(0, 25) : ranked.slice(0, FIRST);

  return (
    <div className="min-w-0">
      <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Top merchants">
        {rows.map((row) => {
          const change = merchantChange(row, currency, compareLabel);
          const category = visuals.label(row.category);
          return (
            <li key={row.merchantKey}>
              <button
                type="button"
                onClick={() => onSelect(row)}
                title={`Show purchases at ${row.merchant}`}
                className="block min-h-[52px] w-full rounded-lg bg-transparent px-2 py-2 text-left transition-colors duration-150 hover:bg-cp-canvas"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Logo src={row.logoUrl} name={row.merchant} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-cp-text">{displayMerchant(row.merchant)}</span>
                    <span className="block text-xs text-cp-muted">
                      {category} · {row.count} {row.count === 1 ? 'purchase' : 'purchases'}
                      {change ? ` · ${change}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-medium text-cp-text tabular-nums">
                    {formatMoney(row.total, currency, { whole: true })}
                  </span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-cp-border" aria-hidden="true">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${max > 0 ? Math.max(2, (row.total / max) * 100) : 0}%`,
                      background: dataColorVar(visuals.slot(row.category)),
                    }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {ranked.length > FIRST ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-2 min-h-10 rounded-md bg-transparent px-2 text-[13px] font-medium text-cp-accent hover:underline"
        >
          {all ? 'Show fewer' : `Show ${Math.min(25, ranked.length)} merchants`}
        </button>
      ) : null}
    </div>
  );
}

interface CardSplitProps {
  cards: readonly CardTotal[];
  currency: string;
  /** Logo of the bank or card issuer, by its name or the card's label; the initial shows without one. */
  institutionLogo?: InstitutionLogoLookup;
}

/** Spend per card or account. */
export function CardSplit({ cards, currency, institutionLogo }: CardSplitProps) {
  if (cards.length === 0) {
    return <p className="m-0 text-sm text-cp-muted">No spending in this period.</p>;
  }
  const positive = cards.reduce((sum, card) => sum + Math.max(0, card.total), 0);
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-cp-border p-0" aria-label="Spending by card">
      {cards.map((card) => {
        const share = positive > 0 && card.total > 0 ? Math.round((card.total / positive) * 100) : 0;
        return (
          <li key={card.cardId} className="flex min-w-0 items-center gap-3 py-2.5">
            <Logo
              src={institutionLogo?.(card.detail) ?? institutionLogo?.(card.label)}
              name={card.detail || card.label}
              size="md"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-cp-text">{card.label}</span>
              <span className="block text-xs text-cp-muted">
                {card.detail ? `${card.detail} · ` : ''}
                {card.count} {card.count === 1 ? 'purchase' : 'purchases'} · {share}% of spend
              </span>
            </span>
            <span className="shrink-0 text-sm font-medium text-cp-text tabular-nums">{formatMoney(card.total, currency)}</span>
          </li>
        );
      })}
    </ul>
  );
}
