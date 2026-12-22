import type { ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { dataColorVar, dataTintVar, type DataSlot } from '@/design/dataColors';
import { categoryIconName } from '@/design/entityIcons';
import type { SpendingDay, SpendingSummary, SpendingTransaction } from '@/features/spending/contract';
import { categoryLabel } from '@/features/spending/categories';
import {
  displayMerchant,
  formatAgo,
  formatMoney,
  formatShortDate,
  monthSoFarLabel,
} from '@/features/spending/format';
import {
  averageDay,
  categoryRows,
  categorySlots,
  previousWeekTotal,
  type KioskCategoryRow,
} from '@/features/spending/kioskData';
import { formatDayHeading } from '@/features/spending/spendingView';

/*
 * Sizes are in em: `.cp-kiosk` (index.css) sets the base size from the screen,
 * so the whole page scales together from a phone to a wall tablet.
 */

const CARD = 'min-w-0 rounded-cp-lg border border-cp-border bg-cp-card';

function purchases(count: number): string {
  return `${count} ${count === 1 ? 'purchase' : 'purchases'}`;
}

function Heading({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-[1em]">
      <h2 className="m-0 text-[1em] font-medium text-cp-text">{children}</h2>
      {note ? <span className="text-[0.85em] text-cp-muted tabular-nums">{note}</span> : null}
    </div>
  );
}

/** Category icon in a well tinted with its data colour. */
function Marker({ name, slot }: { name: string; slot: DataSlot }) {
  return (
    <span
      aria-hidden="true"
      data-slot={slot}
      className="inline-flex h-[1.9em] w-[1.9em] shrink-0 items-center justify-center rounded-[0.5em] [&>svg]:h-[1.1em] [&>svg]:w-[1.1em]"
      style={{ background: dataTintVar(slot), color: dataColorVar(slot) }}
    >
      <AppIcon name={categoryIconName(name)} size={20} color="currentColor" />
    </span>
  );
}

/** "▲ $120 more than last month"; nothing when there is no earlier period. */
function Change({
  current,
  previous,
  currency,
  than,
}: {
  current: number;
  previous: number | null;
  currency: string;
  than: string;
}) {
  if (previous === null) return null;
  const diff = current - previous;
  if (Math.abs(diff) < 0.5) return <>Same as {than}</>;
  const up = diff > 0;
  return (
    <span>
      <span className={up ? 'text-cp-loss' : 'text-cp-gain'}>
        <span aria-hidden="true">{up ? '▲' : '▼'} </span>
        {formatMoney(Math.abs(diff), currency, { whole: true })} {up ? 'more' : 'less'}
      </span>{' '}
      than {than}
    </span>
  );
}

function Stat({
  label,
  value,
  testId,
  children,
  className = '',
}: {
  label: string;
  value: string;
  testId: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`${CARD} px-[1.1em] py-[0.8em] ${className}`}>
      <div className="font-medium text-cp-muted">{label}</div>
      <div className="text-[3.1em] font-medium leading-[1.15] tracking-tight tabular-nums" data-testid={testId}>
        {value}
      </div>
      <div className="text-[0.85em] leading-snug text-cp-muted">{children}</div>
    </div>
  );
}

const RING = { size: 100, radius: 41, width: 15 };

/** Share of the month by category, with the month's total in the middle. */
function CategoryRing({ rows, total, currency }: { rows: readonly KioskCategoryRow[]; total: number; currency: string }) {
  const slices = rows.filter((r) => r.total > 0);
  const sum = slices.reduce((s, r) => s + r.total, 0);
  const length = 2 * Math.PI * RING.radius;
  const gap = slices.length > 1 ? 1.2 : 0;
  const arcs = slices.map((row, i) => ({
    row,
    start: (slices.slice(0, i).reduce((s, r) => s + r.total, 0) / sum) * length,
    // A sliver stays visible next to the gap.
    dash: Math.max(0.6, (row.total / sum) * length - gap),
  }));
  return (
    <div className="relative aspect-square w-[11.5em] max-w-full shrink-0" data-testid="kiosk-ring">
      <svg viewBox={`0 0 ${RING.size} ${RING.size}`} className="block h-full w-full -rotate-90" aria-hidden="true">
        {arcs.map(({ row, start, dash }) => (
          <circle
            key={row.key}
            cx={RING.size / 2}
            cy={RING.size / 2}
            r={RING.radius}
            fill="none"
            stroke={dataColorVar(row.slot)}
            strokeWidth={RING.width}
            strokeDasharray={`${dash} ${length - dash}`}
            strokeDashoffset={-start}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[1.45em] font-medium leading-tight tracking-tight tabular-nums">
          {formatMoney(total, currency, { whole: true })}
        </span>
        <span className="text-[0.8em] text-cp-muted">this month</span>
      </div>
    </div>
  );
}

function CategoryList({ rows, currency }: { rows: readonly KioskCategoryRow[]; currency: string }) {
  return (
    <ul className="m-0 flex min-w-0 flex-1 list-none flex-col gap-[0.25em] p-0" aria-label="Spending by category">
      {rows.map((row) => (
        <li key={row.key} data-testid={`category-row-${row.key}`} className="flex min-w-0 items-center gap-[0.6em]">
          <Marker name={row.label} slot={row.slot} />
          <span className="min-w-0 flex-1 truncate">{row.label}</span>
          <span className="font-medium tabular-nums">{formatMoney(row.total, currency, { whole: true })}</span>
          <span className="w-[2.9em] text-right text-[0.85em] text-cp-muted tabular-nums">{row.share}%</span>
        </li>
      ))}
    </ul>
  );
}

function Empty({ children }: { children: string }) {
  return <p className="m-0 mt-[0.6em] text-cp-muted">{children}</p>;
}

/** Spend per day; today's bar is solid, the dashed line is the average day. */
function DailyBars({ days, currency }: { days: readonly SpendingDay[]; currency: string }) {
  const max = days.reduce((m, d) => Math.max(m, d.total), 0);
  const average = averageDay(days);
  const height = (value: number) => (max > 0 ? (Math.max(0, value) / max) * 100 : 0);
  const last = days.length - 1;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="relative mt-[0.6em] flex min-h-[4.5em] flex-1 items-end gap-[2px] border-b border-cp-border"
        role="img"
        aria-label={`Spending on each of the last ${days.length} days, highest ${formatMoney(max, currency, { whole: true })}`}
      >
        {days.map((d, i) => (
          <div
            key={d.date}
            data-testid="daily-bar"
            title={`${formatShortDate(d.date)}: ${formatMoney(d.total, currency)}`}
            className="flex h-full min-w-0 flex-1 items-end"
          >
            <span
              className="block w-full rounded-t-[4px]"
              style={{
                height: `${height(d.total)}%`,
                background: i === last ? dataColorVar(1) : dataTintVar(1, 50),
              }}
            />
          </div>
        ))}
        {average !== null && average > 0 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-cp-muted opacity-70"
            style={{ bottom: `${height(average)}%` }}
          />
        ) : null}
      </div>
      <div className="mt-[0.25em] flex justify-between text-[0.8em] text-cp-muted tabular-nums" aria-hidden="true">
        {[0, 1, 2, 3].map((step) => {
          const day = days[Math.round((last * step) / 3)];
          return <span key={step}>{step === 3 ? 'Today' : day ? formatShortDate(day.date) : ''}</span>;
        })}
      </div>
    </div>
  );
}

function PurchaseRow({
  tx,
  summary,
  slot,
  today,
}: {
  tx: SpendingTransaction;
  summary: SpendingSummary;
  slot: DataSlot;
  today: string | undefined;
}) {
  const label = categoryLabel(tx.category, summary.customCategories);
  return (
    <li className="flex min-w-0 items-center gap-[0.7em] py-[0.35em]">
      <Marker name={label} slot={slot} />
      <span className="min-w-0 flex-1">
        <span className="block truncate leading-tight">{displayMerchant(tx.merchant)}</span>
        <span className="block truncate text-[0.8em] leading-snug text-cp-muted">
          {formatDayHeading(tx.date, today)} · {label}
          {tx.pending ? ' · Pending' : ''}
        </span>
      </span>
      <span className={`shrink-0 font-medium tabular-nums ${tx.amount < 0 ? 'text-cp-gain' : ''}`}>
        {formatMoney(tx.amount, summary.currency)}
      </span>
    </li>
  );
}

function RecentList({ summary, limit }: { summary: SpendingSummary; limit: number }) {
  const slot = categorySlots(summary.byCategory);
  const today = summary.daily[summary.daily.length - 1]?.date;
  if (summary.recent.length === 0) return <Empty>No purchases yet.</Empty>;
  return (
    <ul className="cp-kiosk-fit m-0 mt-[0.3em] list-none p-0" aria-label="Last purchases">
      {summary.recent.slice(0, limit).map((tx) => (
        <PurchaseRow key={tx.id} tx={tx} summary={summary} slot={slot(tx.category)} today={today} />
      ))}
    </ul>
  );
}

function OtherCurrencies({ summary }: { summary: SpendingSummary }) {
  const others = summary.otherCurrencies.filter((o) => o.monthTotal !== 0);
  if (others.length === 0) return null;
  return (
    <span className="block">
      Plus {others.map((o) => `${formatMoney(o.monthTotal, o.currency, { whole: true })} ${o.currency}`).join(', ')}, not
      in the total
    </span>
  );
}

interface KioskViewProps {
  summary: SpendingSummary;
  now: number;
}

/** Wall tablet: headline numbers, categories, 30 days and the last purchases. */
export function KioskFullView({ summary, now }: KioskViewProps) {
  const { currency, daily } = summary;
  const rows = categoryRows(summary, 6);
  const average = averageDay(daily);
  return (
    <div className="cp-kiosk cp-kiosk-full">
      <header className="flex items-baseline gap-[1em] pr-[3em]">
        <h1 className="m-0 text-[1.25em] font-medium tracking-tight">Spending</h1>
        <span className="text-[0.85em] text-cp-muted" data-testid="kiosk-updated">
          Updated {formatAgo(summary.generatedAt, now)}
        </span>
      </header>

      <div className="cp-kiosk-stats">
        <Stat label="Today" value={formatMoney(summary.today.total, currency, { whole: true })} testId="kiosk-today">
          {purchases(summary.today.count)}
          {average !== null ? ` · average day ${formatMoney(average, currency, { whole: true })}` : ''}
        </Stat>
        <Stat label="Last 7 days" value={formatMoney(summary.week.total, currency, { whole: true })} testId="kiosk-week">
          <Change
            current={summary.week.total}
            previous={previousWeekTotal(daily)}
            currency={currency}
            than="the week before"
          />
        </Stat>
        <Stat
          label={monthSoFarLabel(summary.month.label)}
          value={formatMoney(summary.month.total, currency, { whole: true })}
          testId="kiosk-month"
          className="cp-kiosk-month"
        >
          <Change
            current={summary.month.total}
            previous={summary.month.previousMonthToDateTotal}
            currency={currency}
            than="this time last month"
          />
          <OtherCurrencies summary={summary} />
        </Stat>
      </div>

      <section className={`${CARD} cp-kiosk-categories px-[1.1em] py-[0.9em]`} aria-label="Top categories">
        <Heading note={purchases(summary.month.count)}>Where it went this month</Heading>
        {rows.length === 0 ? (
          <Empty>No spending this month yet.</Empty>
        ) : (
          <div className="mt-[0.7em] flex flex-wrap items-center justify-center gap-[1.6em]">
            <CategoryRing rows={rows} total={summary.month.total} currency={currency} />
            <div className="min-w-[15em] flex-1">
              <CategoryList rows={rows} currency={currency} />
            </div>
          </div>
        )}
      </section>

      <section className={`${CARD} cp-kiosk-daily flex flex-col px-[1.1em] py-[0.9em]`} aria-label="Daily spending">
        <Heading
          note={
            average !== null ? (
              <>
                <span
                  aria-hidden="true"
                  className="mr-[0.5em] inline-block w-[1.8em] border-t-2 border-dashed border-cp-muted align-middle"
                />
                Average {formatMoney(average, currency, { whole: true })} a day
              </>
            ) : undefined
          }
        >
          Last {daily.length} days
        </Heading>
        {daily.length === 0 ? <Empty>No daily data yet.</Empty> : <DailyBars days={daily} currency={currency} />}
      </section>

      <section className={`${CARD} cp-kiosk-recent flex flex-col px-[1.1em] py-[0.9em]`} aria-label="Recent purchases">
        <Heading>Last purchases</Heading>
        <RecentList summary={summary} limit={12} />
      </section>
    </div>
  );
}

/** Phone home screen (?compact=1): the same content, cut down to one card. */
export function KioskCompactView({ summary, now }: KioskViewProps) {
  const { currency } = summary;
  const rows = categoryRows(summary, 5);
  const slices = rows.filter((r) => r.total > 0);
  return (
    <div className="flex min-h-full items-center justify-center p-4 pt-12">
      <div className={`${CARD} w-full max-w-sm p-5 text-base`} data-testid="kiosk-compact">
        <div className="flex items-baseline justify-between">
          <span className="text-cp-muted">Today</span>
          <span className="text-4xl font-medium tracking-tight tabular-nums" data-testid="kiosk-today">
            {formatMoney(summary.today.total, currency, { whole: true })}
          </span>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-cp-muted">{monthSoFarLabel(summary.month.label)}</span>
          <span className="text-2xl font-medium tabular-nums" data-testid="kiosk-month">
            {formatMoney(summary.month.total, currency, { whole: true })}
          </span>
        </div>
        <div className="text-right text-sm text-cp-muted">
          <Change
            current={summary.month.total}
            previous={summary.month.previousMonthToDateTotal}
            currency={currency}
            than="this time last month"
          />
        </div>
        {slices.length > 0 ? (
          <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            {slices.map((row) => (
              <span key={row.key} className="min-w-1" style={{ flexGrow: row.total, flexBasis: 0, background: dataColorVar(row.slot) }} />
            ))}
          </div>
        ) : null}
        <div className="mt-3">
          {rows.length === 0 ? <Empty>No spending this month yet.</Empty> : <CategoryList rows={rows} currency={currency} />}
        </div>
        <div className="mt-4 border-t border-cp-border pt-3">
          <RecentList summary={summary} limit={3} />
        </div>
        <div className="mt-3 text-xs text-cp-muted" data-testid="kiosk-updated">
          Updated {formatAgo(summary.generatedAt, now)}
        </div>
      </div>
    </div>
  );
}
