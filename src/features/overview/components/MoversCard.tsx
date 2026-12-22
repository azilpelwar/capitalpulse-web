import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/design/Logo';
import { Segmented } from '@/design/Segmented';
import { CardNote, OverviewCard, SEGMENTED_TOUCH } from '@/features/overview/components/OverviewCard';
import { formatSignedMoney, MOVERS_HINT } from '@/features/overview/overviewFormat';
import { holdingsHref } from '@/features/overview/overviewInsights';
import { buildMovers, type Move, type Mover, type MoverPeriod, type Position } from '@/features/overview/overviewModel';
import { PriceLine } from '@/features/portfolio/PriceLine';
import type { HoldingSparkline } from '@/hooks/usePortfolioSparklines';

interface MoversCardProps {
  positions: readonly Position[];
  currency: string;
  /** The price line of a security by its `priceKey`. Left out: no lines are drawn. */
  lineOf?: (priceKey: string | null | undefined) => HoldingSparkline;
}

const MOVERS_EMPTY: Record<MoverPeriod, string> = {
  today: 'No moves recorded today yet.',
  month: 'No month of price history yet.',
  all: 'Nothing has moved yet.',
};

interface MoversBodyProps extends MoversCardProps {
  period: MoverPeriod;
  /** The one-month move of a position, for the "1M" period. */
  monthOf?: (position: Position) => Move | null;
  /** Rows per side. */
  limit?: number;
}

/** The two lists without a card around them: `HoldingsCard` shows them under its own switches. */
export function MoversBody({ positions, currency, lineOf, period, monthOf, limit = 3 }: MoversBodyProps) {
  const { gaining, losing } = buildMovers(positions, period, limit, monthOf);
  if (gaining.length === 0 && losing.length === 0) return <CardNote>{MOVERS_EMPTY[period]}</CardNote>;
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-3 lg:grid-cols-2">
      <MoverList title="Gaining" tone="text-cp-gain" movers={gaining} currency={currency} lineOf={lineOf} empty="Nothing is up." />
      <MoverList title="Losing" tone="text-cp-loss" movers={losing} currency={currency} lineOf={lineOf} empty="Nothing is down." />
    </div>
  );
}

/** Biggest gains and losses by amount, today or since bought. Each row opens the holding. */
export function MoversCard({ positions, currency, lineOf }: MoversCardProps) {
  const hasToday = positions.some((position) => position.dayChange != null && position.dayChange !== 0);
  const [picked, setPicked] = useState<MoverPeriod | null>(null);
  const period: MoverPeriod = picked ?? (hasToday ? 'today' : 'all');

  return (
    <OverviewCard
      title="Movers"
      hint={MOVERS_HINT[period]}
      actions={
        hasToday && (
          <Segmented
            ariaLabel="Movers period"
            options={[
              { value: 'today', label: 'Today' },
              { value: 'all', label: 'All time' },
            ]}
            value={period}
            onChange={setPicked}
            className={SEGMENTED_TOUCH}
          />
        )
      }
    >
      <div className="[&>div]:lg:grid-cols-1">
        <MoversBody positions={positions} currency={currency} lineOf={lineOf} period={period} />
      </div>
    </OverviewCard>
  );
}

interface MoverListProps {
  title: string;
  tone: string;
  movers: readonly Mover[];
  currency: string;
  empty: string;
  lineOf?: MoversCardProps['lineOf'];
}

function MoverList({ title, tone, movers, currency, empty, lineOf }: MoverListProps) {
  return (
    <div>
      <h3 className={`m-0 text-xs font-medium ${tone}`}>{title}</h3>
      {movers.length === 0 ? (
        <p className="m-0 py-2 text-[13px] text-cp-muted">{empty}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {movers.map(({ position, amount, percent }) => (
            <li key={position.id} className="border-b border-cp-border last:border-b-0">
              <Link
                to={holdingsHref({ q: position.symbol })}
                className="flex min-h-[52px] min-w-0 items-center gap-3 rounded-md py-2 text-cp-text no-underline hover:bg-cp-canvas"
              >
                <Logo src={position.logoUrl} name={position.name ?? position.symbol} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{position.title ?? position.symbol}</span>
                  <span className="block truncate text-xs text-cp-muted">
                    {[position.name !== (position.title ?? position.symbol) ? position.name : null, position.accounts.join(', ')]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                {lineOf && (
                  // The price over the last year; its own colour says which way that went.
                  <span className="flex w-16 shrink-0 justify-end sm:w-20" data-mover-line>
                    <PriceLine line={lineOf(position.priceKey)} width={64} />
                  </span>
                )}
                <span className={`shrink-0 text-right tabular-nums ${tone}`}>
                  <span className="block text-sm font-medium">{formatSignedMoney(amount, currency)}</span>
                  {percent != null && (
                    <span className="block text-xs">
                      {amount > 0 ? '▲' : '▼'} {Math.abs(percent).toFixed(1)}%
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default MoversCard;
