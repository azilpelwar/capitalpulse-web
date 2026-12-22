import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { SectorIcon } from '@/design/EntityIcon';
import { Logo } from '@/design/Logo';
import { dataColorVar, type DataSlot } from '@/design/dataColors';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import type { Allocation, AnalyticsSummary, Performance } from '@/types/analytics';
import type { CurrencyCode } from '@/types/currency';
import { convertMixedCurrencyTotals } from '@/utils/currencyTotals';
import {
  formatMoney,
  formatShare,
  formatSignedMoney,
  formatSignedPercent,
  gainLossClass,
} from '@/features/overview/overviewFormat';
import { bestAndWorstToday, lotsFromPositions, type Position } from '@/features/overview/overviewModel';
import { concentrationOf, costStanding, type Lot } from '@/lib/portfolio/portfolioStats';
import { holdingsHref } from '@/features/overview/overviewInsights';

interface OverviewSummaryProps {
  summary?: AnalyticsSummary | null;
  allocation?: Allocation;
  performance?: Performance | null;
  /** Positions in the display currency, largest first. Empty until holdings load. */
  positions: readonly Position[];
  /**
   * The holdings behind the positions, one per account. Given once the
   * holdings have loaded; the counts then come from them, not from analytics.
   */
  lots?: readonly Lot[];
  currency?: CurrencyCode;
}

const INVESTMENTS_SLOT: DataSlot = 1;
const CASH_SLOT: DataSlot = 3;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Top of the Overview: the net worth with what it is made of, and four tiles
 * (today, total gain, holdings, largest holding). Every number comes from the
 * analytics and holdings APIs, converted per currency into the display currency.
 */
export function OverviewSummary({ summary, allocation, performance, positions, lots, currency }: OverviewSummaryProps) {
  const { displayCurrency, convertAmount } = useDisplayCurrency(currency);
  if (!summary) return null;

  const totals = convertMixedCurrencyTotals({
    summary,
    allocation,
    performance,
    displayCurrency,
    convertAmount,
  });
  const hasCash = (allocation?.cash?.accounts?.length ?? 0) > 0;
  const headline = hasCash ? totals.netWorth : totals.totalValue;
  // Day change comes from holdings; as a share of net worth once cash is in.
  const dayPercent = hasCash
    ? headline - totals.dayChange !== 0
      ? (totals.dayChange / (headline - totals.dayChange)) * 100
      : 0
    : totals.dayChangePercentage;

  // One set of numbers for this page and Holdings: see `portfolioStats`.
  const numbers = concentrationOf(lots ?? lotsFromPositions(positions));
  const standing = costStanding(lots ?? lotsFromPositions(positions));
  // A holding is one security in one account. Counted from the holdings
  // themselves once they are here, so it matches the Holdings page.
  const holdingsCount = lots ? numbers.holdings : (summary.holdingsCount ?? positions.length);
  // Shown only when it says something: the same security sits in several accounts.
  const securitiesCount = lots && numbers.securities !== numbers.holdings ? numbers.securities : null;
  const currencies = summary.currenciesCount ?? 0;
  const brokers = summary.brokersCount ?? 0;
  const investmentsShare = headline > 0 ? (totals.totalValue / headline) * 100 : 0;

  const { best, worst } = bestAndWorstToday(positions);
  const todayParts = [
    best ? `Best: ${best.title ?? best.symbol} ${formatSignedPercent(best.dayChangePercent)}` : null,
    worst ? `Worst: ${worst.title ?? worst.symbol} ${formatSignedPercent(worst.dayChangePercent)}` : null,
  ].filter(Boolean);

  const hasCost = standing.above + standing.below + standing.level > 0;
  const largest = positions[0];
  const { topCount } = numbers;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section
        aria-label={hasCash ? 'Net worth' : 'Total value'}
        className="flex min-w-0 flex-col gap-3.5 rounded-cp-md border border-cp-border bg-cp-card p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="m-0 text-xs font-medium text-cp-muted">{hasCash ? 'Net worth' : 'Total value'}</h2>
          <span className={`text-[13px] font-medium tabular-nums ${gainLossClass(dayPercent)}`}>
            {dayPercent > 0 ? '▲ ' : dayPercent < 0 ? '▼ ' : ''}
            {Math.abs(dayPercent).toFixed(2)}% today
          </span>
        </div>
        <div className="flex items-center gap-1">
          <p
            data-testid="overview-headline"
            className="m-0 min-w-0 break-words text-[32px] font-medium leading-none tracking-tight text-cp-text tabular-nums sm:text-[40px]"
          >
            {formatMoney(headline, displayCurrency)}
            <span className="ml-2 align-middle text-xs font-medium tracking-normal text-cp-muted">{displayCurrency}</span>
          </p>
          <HideAmountsToggle variant="inline" size={16} className="[&>button]:h-10 [&>button]:w-10" />
        </div>

        {hasCash && (
          <>
            <div aria-hidden="true" className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
              <span style={{ width: `${investmentsShare}%`, background: dataColorVar(INVESTMENTS_SLOT) }} />
              <span className="flex-1" style={{ background: dataColorVar(CASH_SLOT) }} />
            </div>
            <dl className="m-0 flex flex-col gap-1.5 text-[13px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex min-w-0 items-center gap-2 text-cp-text">
                  <SectorIcon name="stocks" slot={INVESTMENTS_SLOT} />
                  Investments
                </dt>
                <dd className="m-0 tabular-nums text-cp-text">{formatMoney(totals.totalValue, displayCurrency)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex min-w-0 items-center gap-2 text-cp-text">
                  <SectorIcon name="cash" slot={CASH_SLOT} />
                  Cash
                </dt>
                <dd className="m-0 tabular-nums text-cp-text">{formatMoney(totals.cashValue, displayCurrency)}</dd>
              </div>
            </dl>
          </>
        )}
        <p className="m-0 text-[13px] text-cp-muted">
          {[
            count(holdingsCount, 'holding', 'holdings'),
            currencies > 0 ? count(currencies, 'currency', 'currencies') : null,
            brokers > 0 ? count(brokers, 'broker', 'brokers') : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </section>

      <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4">
        <Tile label="Today">
          <TileValue className={gainLossClass(totals.dayChange)}>
            {formatSignedMoney(totals.dayChange, displayCurrency)}
          </TileValue>
          <TileNote>
            {todayParts.length > 0 ? todayParts.join(' · ') : `${formatSignedPercent(dayPercent, 2)} on the day`}
          </TileNote>
        </Tile>

        <Tile label="Total gain">
          <TileValue className={gainLossClass(totals.totalPnl)}>
            {formatSignedMoney(totals.totalPnl, displayCurrency)}
          </TileValue>
          <TileNote>
            {formatSignedPercent(totals.returnPercentage)} on {formatMoney(totals.totalInvested, displayCurrency)} invested
          </TileNote>
        </Tile>

        <Tile label="Holdings">
          <TileValue>{holdingsCount}</TileValue>
          <TileNote>
            {[
              securitiesCount != null ? count(securitiesCount, 'security', 'securities') : null,
              hasCost
                ? `${standing.above} above cost · ${standing.below} below`
                : [count(currencies, 'currency', 'currencies'), count(brokers, 'broker', 'brokers')].join(' · '),
              standing.unknown > 0 ? `${standing.unknown} cost unknown` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </TileNote>
        </Tile>

        {largest ? (
          <Tile label="Largest holding">
            <Link
              to={holdingsHref({ q: largest.symbol })}
              className="flex min-h-10 min-w-0 items-center gap-2 rounded-md text-cp-text hover:underline"
            >
              <Logo src={largest.logoUrl} name={largest.name ?? largest.symbol} size="sm" />
              <span className="min-w-0 truncate text-lg font-medium leading-6 sm:text-[22px]">{largest.title ?? largest.symbol}</span>
            </Link>
            <TileNote>
              {formatShare(largest.share)} of investments
              {topCount > 1 ? ` · top ${topCount}: ${formatShare(numbers.topShare)}` : ''}
            </TileNote>
          </Tile>
        ) : (
          <Tile label="Return">
            <TileValue className={gainLossClass(totals.returnPercentage)}>
              {formatSignedPercent(totals.returnPercentage, 2)}
            </TileValue>
            <TileNote>Since you bought, across all holdings</TileNote>
          </Tile>
        )}
      </div>
    </div>
  );
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="flex min-w-0 flex-col gap-1.5 rounded-cp-md border border-cp-border bg-cp-card p-3.5 sm:p-4"
    >
      <h3 className="m-0 text-xs font-medium text-cp-muted">{label}</h3>
      {children}
    </section>
  );
}

function TileValue({ children, className = 'text-cp-text' }: { children: ReactNode; className?: string }) {
  return (
    <p className={`m-0 min-w-0 break-words text-lg font-medium leading-6 tabular-nums sm:text-[22px] sm:leading-7 ${className}`}>
      {children}
    </p>
  );
}

function TileNote({ children }: { children: ReactNode }) {
  return <p className="m-0 text-xs leading-[18px] text-cp-muted">{children}</p>;
}

export default OverviewSummary;
