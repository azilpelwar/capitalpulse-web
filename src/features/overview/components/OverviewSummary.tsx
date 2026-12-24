import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { SectorIcon } from '@/design/EntityIcon';
import { dataColorVar, type DataSlot } from '@/design/dataColors';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import type { Allocation, AnalyticsSummary, Performance } from '@/types/analytics';
import type { CurrencyCode } from '@/types/currency';
import { convertMixedCurrencyTotals } from '@/utils/currencyTotals';
import {
  formatMoney,
  formatSignedMoney,
  formatSignedPercent,
  gainLossClass,
} from '@/features/overview/overviewFormat';
import { lotsFromPositions, type Position } from '@/features/overview/overviewModel';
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
  /** The chart shown beside the numbers, in the same card. */
  chart?: ReactNode;
}

const INVESTMENTS_SLOT: DataSlot = 1;
const CASH_SLOT: DataSlot = 3;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Top of the Overview, one card: the net worth, today's move, the total gain
 * and what the net worth is made of, with the chart beside them. Every number
 * comes from the analytics and holdings APIs, converted per currency into the
 * display currency.
 */
export function OverviewSummary({ summary, allocation, performance, positions, lots, currency, chart }: OverviewSummaryProps) {
  const { displayCurrency, convertAmount, canConvert } = useDisplayCurrency(currency);
  if (!summary) return null;

  const totals = convertMixedCurrencyTotals({
    summary,
    allocation,
    performance,
    displayCurrency,
    convertAmount,
    canConvert,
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

  return (
    <section
      aria-label={hasCash ? 'Net worth' : 'Total value'}
      className="grid min-w-0 grid-cols-1 rounded-cp-md border border-cp-border bg-cp-card lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
    >
      <div className="flex min-w-0 flex-col gap-3.5 p-4 sm:p-5">
        <h2 className="m-0 text-xs font-medium text-cp-muted">{hasCash ? 'Net worth' : 'Total value'}</h2>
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

        <dl className="m-0 grid grid-cols-2 gap-3">
          <Stat label="Today">
            <StatValue className={gainLossClass(totals.dayChange)}>
              {formatSignedMoney(totals.dayChange, displayCurrency)}
            </StatValue>
            <StatNote>{formatSignedPercent(dayPercent, 2)} on the day</StatNote>
          </Stat>
          <Stat label="Total gain">
            <StatValue className={gainLossClass(totals.totalPnl)}>
              {formatSignedMoney(totals.totalPnl, displayCurrency)}
            </StatValue>
            <StatNote>
              {formatSignedPercent(totals.returnPercentage)} on {formatMoney(totals.totalInvested, displayCurrency)} invested
              {/* Gain covers only holdings whose cost is known: say how many, so it never reads as the whole portfolio. */}
              {standing.unknown > 0 && ` · ${holdingsCount - standing.unknown} of ${holdingsCount} holdings`}
            </StatNote>
          </Stat>
        </dl>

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
        <p className="m-0 text-[13px] text-cp-muted" data-testid="overview-counts">
          <Link
            to={holdingsHref()}
            className="inline-flex min-h-10 min-w-10 items-center rounded-md font-medium text-cp-accent hover:underline md:min-h-0 md:min-w-0"
          >
            {count(holdingsCount, 'holding', 'holdings')}
          </Link>
          {[
            securitiesCount != null ? count(securitiesCount, 'security', 'securities') : null,
            currencies > 0 ? count(currencies, 'currency', 'currencies') : null,
            brokers > 0 ? count(brokers, 'broker', 'brokers') : null,
            standing.unknown > 0 ? `${standing.unknown} with cost unknown` : null,
          ]
            .filter(Boolean)
            .map((part) => ` · ${part}`)
            .join('')}
        </p>
      </div>

      {chart && (
        <div className="min-w-0 border-t border-cp-border p-4 sm:p-5 lg:border-l lg:border-t-0">{chart}</div>
      )}
    </section>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-col gap-0.5 border-l-2 border-cp-border pl-3">
      <dt className="text-xs font-medium text-cp-muted">{label}</dt>
      <dd className="m-0 flex min-w-0 flex-col gap-0.5">{children}</dd>
    </div>
  );
}

function StatValue({ children, className = 'text-cp-text' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`min-w-0 break-words text-lg font-medium leading-6 tabular-nums sm:text-xl ${className}`}>{children}</span>
  );
}

function StatNote({ children }: { children: ReactNode }) {
  return <span className="text-xs leading-[18px] text-cp-muted">{children}</span>;
}

export default OverviewSummary;
