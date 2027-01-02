import { useState } from 'react';
import { CategoryIcon } from '@/design/EntityIcon';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { displayMerchant, formatMoney, formatShortDate } from '@/features/spending/format';
import type { UpcomingCharge } from '@/features/spending/periodContract';
import { daysAway } from '@/features/spending/spendingInsights';

interface ComingUpProps {
  /** Recurring charges expected in the next 14 days, soonest first. */
  upcoming: readonly UpcomingCharge[];
  /** The page's currency: only charges in it are added up. */
  currency: string;
  visuals: CategoryVisuals;
  /** Opens the Recurring tab. */
  onSeeRecurring: () => void;
  limit?: number;
}

/** The next recurring charges, in the side rail: a few, the rest behind "+N more". */
export function ComingUp({ upcoming, currency, visuals, onSeeRecurring, limit = 3 }: ComingUpProps) {
  const [expanded, setExpanded] = useState(false);
  const total = upcoming.filter((charge) => charge.currency === currency).reduce((sum, charge) => sum + charge.amount, 0);
  const hidden = Math.max(0, upcoming.length - limit);
  const shown = expanded ? upcoming : upcoming.slice(0, limit);
  const link = 'inline-flex min-h-10 items-center rounded-md bg-transparent text-[13px] font-medium text-cp-accent hover:underline md:min-h-8';

  return (
    <section aria-label="Coming up" data-testid="coming-up" className="min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-base font-medium tracking-tight text-cp-text">Coming up</h2>
        <span className="text-xs text-cp-muted">
          next 14 days{upcoming.length > 0 ? <> · {formatMoney(total, currency, { whole: true })}</> : null}
        </span>
      </div>
      {upcoming.length === 0 ? (
        <p className="m-0 mt-2 text-[13px] text-cp-muted">No recurring charge is expected.</p>
      ) : (
        <ul className="m-0 mt-1.5 list-none divide-y divide-cp-border p-0">
          {shown.map((charge) => (
            <li key={`${charge.seriesId}-${charge.expectedDate}`} className="flex items-center justify-between gap-3 py-2 text-[13px]">
              <CategoryIcon name={visuals.label(charge.category)} icon={visuals.icon(charge.category)} slot={visuals.slot(charge.category)} size="lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-cp-text">{displayMerchant(charge.merchant)}</span>
                <span className="block text-xs text-cp-muted">
                  {formatShortDate(charge.expectedDate)} · {daysAway(charge.daysUntil)}
                  {charge.plannedCancel ? ' · planning to cancel' : ''}
                </span>
              </span>
              <span className="shrink-0 tabular-nums text-cp-text">{formatMoney(charge.amount, charge.currency)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
        {hidden > 0 ? (
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded((open) => !open)} className={link}>
            {expanded ? 'Show fewer' : `+${hidden} more`}
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={onSeeRecurring} className={link}>
          See all recurring
        </button>
      </div>
    </section>
  );
}
