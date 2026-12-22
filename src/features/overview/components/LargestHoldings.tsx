import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/design/Logo';
import { createDataColorScale } from '@/design/dataColors';
import { OverviewCard } from '@/features/overview/components/OverviewCard';
import { formatMoney, formatShare } from '@/features/overview/overviewFormat';
import { holdingsHref } from '@/features/overview/overviewInsights';
import { humanizeLabel } from '@/utils/labels';
import { UNCLASSIFIED_SECTOR, type Position } from '@/features/overview/overviewModel';
import { PriceLine } from '@/features/portfolio/PriceLine';
import type { HoldingSparkline } from '@/hooks/usePortfolioSparklines';

interface LargestHoldingsProps {
  positions: readonly Position[];
  currency: string;
  /** How many holdings the user has in all, for the "All N holdings" link. */
  holdingsCount?: number;
  limit?: number;
  /** The price line of a security by its `priceKey`. Left out: no lines are drawn. */
  lineOf?: (priceKey: string | null | undefined) => HoldingSparkline;
  /** Without a card around it: `HoldingsCard` shows it under its own switches. */
  embedded?: boolean;
}

/**
 * The largest holdings with their share of the investments. The bar is as long
 * as the holding is large (the first one fills the track) and takes the data
 * colour of its sector, or of its currency while sectors are not known.
 */
export function LargestHoldings({ positions, currency, holdingsCount, limit = 5, lineOf, embedded = false }: LargestHoldingsProps) {
  const bySector = positions.some((position) => position.sector != null);
  const groupOf = (position: Position) =>
    bySector ? (position.sector ?? UNCLASSIFIED_SECTOR) : position.currency;

  // Colour follows the group across ALL positions (largest group first), not only the rows shown.
  const scale = useMemo(() => {
    const totals = new Map<string, number>();
    for (const position of positions) {
      const group = bySector ? (position.sector ?? UNCLASSIFIED_SECTOR) : position.currency;
      totals.set(group, (totals.get(group) ?? 0) + position.value);
    }
    return createDataColorScale([...totals.entries()].sort((a, b) => b[1] - a[1]).map(([group]) => group));
  }, [positions, bySector]);

  const rows = positions.slice(0, limit);
  if (rows.length === 0) return null;
  const largest = rows[0]?.value ?? 0;
  const total = holdingsCount ?? positions.length;

  const body = (
    <>
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map((position) => {
          const group = groupOf(position);
          return (
            <li key={position.id} className="border-b border-cp-border last:border-b-0">
              <Link
                to={holdingsHref({ q: position.symbol })}
                className="flex min-h-[52px] min-w-0 items-center gap-3 rounded-md py-2 text-cp-text no-underline hover:bg-cp-canvas"
              >
                <Logo src={position.logoUrl} name={position.name ?? position.symbol} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-sm font-medium">{position.title ?? position.symbol}</span>
                    <span className="shrink-0 text-sm tabular-nums">{formatMoney(position.value, currency)}</span>
                  </span>
                  <span className="mt-1 flex items-center gap-2">
                    <span aria-hidden="true" className="h-1.5 min-w-0 flex-1 rounded-full bg-cp-border">
                      <span
                        data-chart-mark
                        className="block h-full rounded-full"
                        style={{
                          width: `${largest > 0 ? Math.max(2, (position.value / largest) * 100) : 0}%`,
                          background: scale.color(group),
                        }}
                      />
                    </span>
                    <span className="max-w-[55%] shrink-0 truncate text-right text-xs text-cp-muted">
                      {formatShare(position.share)} · {humanizeLabel(group)}
                    </span>
                  </span>
                </span>
                {lineOf && (
                  // Beside the amount from tablet width up; on a phone the row has no room for it.
                  <span className="hidden w-20 shrink-0 justify-end sm:flex" data-largest-line>
                    <PriceLine line={lineOf(position.priceKey)} width={64} />
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="m-0 text-xs leading-5 text-cp-muted">
        {lineOf && <span className="hidden sm:inline">The line is the price over the last year. </span>}
        Bar colour is the {bySector ? 'sector' : 'currency'}, so a wall of one colour means one{' '}
        {bySector ? 'sector' : 'currency'}.
      </p>
    </>
  );
  if (embedded) return body;

  return (
    <OverviewCard
      title="Largest holdings"
      actions={
        <Link
          to={holdingsHref()}
          className="inline-flex min-h-10 items-center rounded-md text-[13px] font-medium text-cp-accent hover:underline"
        >
          All {total} {total === 1 ? 'holding' : 'holdings'}
        </Link>
      }
    >
      {body}
    </OverviewCard>
  );
}

export default LargestHoldings;
