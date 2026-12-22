import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Segmented } from '@/design/Segmented';
import HoldingsMap from '@/features/overview/components/HoldingsMap';
import LargestHoldings from '@/features/overview/components/LargestHoldings';
import { MoversBody } from '@/features/overview/components/MoversCard';
import { MOVERS_HINT } from '@/features/overview/overviewFormat';
import { OverviewCard, SEGMENTED_TOUCH } from '@/features/overview/components/OverviewCard';
import { holdingsHref } from '@/features/overview/overviewInsights';
import { monthMove, type Move, type MoverPeriod, type Position } from '@/features/overview/overviewModel';
import type { HoldingSparkline } from '@/hooks/usePortfolioSparklines';

export type HoldingsCardView = 'movers' | 'largest' | 'map';

interface HoldingsCardProps {
  /** Positions (securities) in the display currency, largest first. */
  positions: readonly Position[];
  currency: string;
  /** How many holdings the user has in all (one per account), for the link to the full list. */
  holdingsCount?: number;
  /** The price line of a security by its `priceKey`. Left out: no lines, and no "1M" period. */
  lineOf?: (priceKey: string | null | undefined) => HoldingSparkline;
}

/** How much each view shows, whatever the size of the portfolio. The full list is one link away. */
const HOLDINGS_CARD_LIMITS = { moversPerSide: 3, largest: 6 } as const;

const VIEWS: readonly { value: HoldingsCardView; label: string }[] = [
  { value: 'movers', label: 'Movers' },
  { value: 'largest', label: 'Largest' },
  { value: 'map', label: 'Map' },
];

const PERIOD_LABEL: Record<MoverPeriod, string> = { today: 'Today', month: '1M', all: 'All time' };

/**
 * The holdings on the Overview as one card: what moved, what is largest, and
 * the map, one at a time. The card never grows with the portfolio; the
 * Holdings page has the full list.
 */
export function HoldingsCard({ positions, currency, holdingsCount, lineOf }: HoldingsCardProps) {
  const [view, setView] = useState<HoldingsCardView>('movers');
  const [picked, setPicked] = useState<MoverPeriod | null>(null);

  const monthOf = useCallback(
    (position: Position): Move | null => {
      const line = lineOf?.(position.priceKey);
      return line?.status === 'ready' ? monthMove(line.closes, position.value) : null;
    },
    [lineOf],
  );

  const hasToday = positions.some((position) => position.dayChange != null && position.dayChange !== 0);
  const hasMonth = lineOf != null && positions.some((position) => monthOf(position) != null);
  const periods: MoverPeriod[] = [...(hasToday ? (['today'] as const) : []), ...(hasMonth ? (['month'] as const) : []), 'all'];
  const period: MoverPeriod = picked && periods.includes(picked) ? picked : (periods[0] ?? 'all');
  const total = holdingsCount ?? positions.reduce((sum, position) => sum + (position.lots ?? 1), 0);

  if (positions.length === 0) return null;

  return (
    <OverviewCard
      title="Holdings"
      hint={view === 'movers' ? MOVERS_HINT[period] : view === 'largest' ? 'Your largest holdings and their share of the investments.' : undefined}
      actions={
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <Segmented ariaLabel="Holdings view" options={VIEWS} value={view} onChange={setView} className={SEGMENTED_TOUCH} />
          {view !== 'largest' && periods.length > 1 && (
            <Segmented
              ariaLabel="Period"
              options={periods.map((value) => ({ value, label: PERIOD_LABEL[value], ariaLabel: value === 'month' ? '1 month' : undefined }))}
              value={period}
              onChange={setPicked}
              className={SEGMENTED_TOUCH}
            />
          )}
        </div>
      }
    >
      {view === 'movers' && (
        <MoversBody
          positions={positions}
          currency={currency}
          lineOf={lineOf}
          period={period}
          monthOf={monthOf}
          limit={HOLDINGS_CARD_LIMITS.moversPerSide}
        />
      )}
      {view === 'largest' && (
        <LargestHoldings
          embedded
          positions={positions}
          currency={currency}
          lineOf={lineOf}
          limit={HOLDINGS_CARD_LIMITS.largest}
        />
      )}
      {view === 'map' && (
        <HoldingsMap
          embedded
          positions={positions}
          currency={currency}
          holdingsCount={holdingsCount}
          period={period}
          monthOf={monthOf}
        />
      )}
      {view !== 'map' && (
        <Link
          to={holdingsHref()}
          className="inline-flex min-h-10 items-center self-start rounded-md text-[13px] font-medium text-cp-accent hover:underline md:min-h-8"
        >
          {total === 1 ? 'See the holding' : `See all ${total} holdings`}
        </Link>
      )}
    </OverviewCard>
  );
}

export default HoldingsCard;
