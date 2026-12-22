import { useState } from 'react';
import { Logo } from '@/design/Logo';
import { Segmented } from '@/design/Segmented';
import { OverviewCard, SEGMENTED_TOUCH } from '@/features/overview/components/OverviewCard';
import {
  formatMoney,
  formatSignedMoney,
  formatSignedPercent,
  gainLossClass,
} from '@/features/overview/overviewFormat';
import type { GainRow } from '@/features/overview/overviewModel';

type GainGrouping = 'currency' | 'account';

interface GainBreakdownProps {
  /** Gain per holding currency (performance API). */
  byCurrency: readonly GainRow[];
  /** Gain per institution (holdings API). Empty when holdings did not load. */
  byAccount: readonly GainRow[];
  currency: string;
  /** Logo of an institution by name (`useInstitutionLogos`). Without it, or without a match, the initial shows. */
  logoFor?: (institution: string) => string | undefined;
}

/**
 * Where the unrealized gain comes from: per currency or per institution.
 * The bar compares the size of each gain or loss; green and red are used
 * only for that.
 */
export function GainBreakdown({ byCurrency, byAccount, currency, logoFor }: GainBreakdownProps) {
  const [picked, setPicked] = useState<GainGrouping | null>(null);
  const options = [
    byCurrency.length > 0 ? ({ value: 'currency', label: 'Currency' } as const) : null,
    byAccount.length > 0 ? ({ value: 'account', label: 'Institution' } as const) : null,
  ].filter((option) => option != null);
  const grouping: GainGrouping | undefined = options.find((option) => option.value === picked)?.value ?? options[0]?.value;
  if (!grouping) return null;

  const rows = grouping === 'currency' ? byCurrency : byAccount;
  const unknownCost =
    grouping === 'account' ? rows.reduce((sum, row) => sum + (row.unknownCostCount ?? 0), 0) : 0;
  const largest = rows.reduce((max, row) => Math.max(max, Math.abs(row.gain)), 0);

  return (
    <OverviewCard
      title="Where the gain comes from"
      hint={`Unrealized gain since you bought, converted to ${currency}.`}
      actions={
        options.length > 1 && (
          <Segmented
            ariaLabel="Group gain by"
            options={options}
            value={grouping}
            onChange={setPicked}
            className={SEGMENTED_TOUCH}
          />
        )
      }
    >
      <ul className="m-0 grid list-none grid-cols-1 gap-x-8 p-0 lg:grid-cols-2">
        {rows.map((row) => (
          <li key={row.key} className="flex min-w-0 items-center gap-3 border-b border-cp-border py-2.5">
            <Logo src={grouping === 'account' ? logoFor?.(row.label) : undefined} name={row.label} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-sm font-medium text-cp-text">{row.label}</span>
                <span className={`shrink-0 text-sm font-medium tabular-nums ${gainLossClass(row.gain)}`}>
                  {row.invested > 0 || !row.unknownCostCount ? formatSignedMoney(row.gain, currency) : '—'}
                </span>
              </span>
              <span className="mt-1 flex items-center gap-2">
                <span aria-hidden="true" className="h-1.5 min-w-0 flex-1 rounded-full bg-cp-border">
                  <span
                    data-chart-mark
                    className={`block h-full rounded-full ${row.gain >= 0 ? 'bg-cp-gain' : 'bg-cp-loss'}`}
                    style={{ width: `${largest > 0 ? Math.max(2, (Math.abs(row.gain) / largest) * 100) : 0}%` }}
                  />
                </span>
                <span className="shrink-0 text-right text-xs tabular-nums text-cp-muted">
                  {row.invested > 0 || !row.unknownCostCount ? (
                    <>
                      {row.returnPercent != null ? `${formatSignedPercent(row.returnPercent)} on ` : ''}
                      {formatMoney(row.invested, currency)}
                    </>
                  ) : (
                    'Cost unknown'
                  )}
                </span>
              </span>
            </span>
          </li>
        ))}
      </ul>
      {unknownCost > 0 && (
        <p className="m-0 text-xs leading-5 text-cp-muted">
          {unknownCost === 1
            ? '1 holding has no cost on record and is left out of the gain.'
            : `${unknownCost} holdings have no cost on record and are left out of the gain.`}
        </p>
      )}
    </OverviewCard>
  );
}

export default GainBreakdown;
