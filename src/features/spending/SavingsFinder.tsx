import { useState } from 'react';
import { CategoryIcon } from '@/design/EntityIcon';
import { Flag } from '@/design/Flag';
import { Logo } from '@/design/Logo';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { displayMerchant, formatMoney, formatShortDate } from '@/features/spending/format';
import type { InsightFlag, RecurringResponse, RecurringSeries } from '@/features/spending/periodContract';
import { cadenceLabel, daysAway, flagShortLabel, savingsLines } from '@/features/spending/spendingInsights';
import { addDays, localToday } from '@/features/spending/spendingView';
import { formatCurrencyCode } from '@/utils/labels';

interface SavingsFinderProps {
  data: RecurringResponse;
  visuals: CategoryVisuals;
  /** Series whose review is open (the page opens one when an insight points at it). */
  openSeriesId: string | null;
  onToggleSeries: (seriesId: string | null) => void;
  /** Save or remove a cancel plan. Rejects on failure. */
  onCancelPlan: (series: RecurringSeries, planned: boolean) => Promise<void>;
  /** Filter the purchase list to this merchant. */
  onShowMerchant: (series: RecurringSeries) => void;
  /**
   * "Not a subscription": hide this series. `data` is expected to come back
   * without it (the page filters on the saved choice). Left out: no such action.
   */
  onHideSeries?: (series: RecurringSeries) => void;
  /** Series hidden that way, listed under the table with a way back. */
  hiddenSeries?: readonly RecurringSeries[];
  onRestoreSeries?: (series: RecurringSeries) => void;
  /** A hide or restore that could not be saved. */
  hideError?: string | null;
}

const actionClass =
  'inline-flex min-h-10 items-center rounded-cp border border-cp-border bg-transparent px-3 text-[13px] font-medium text-cp-text transition-colors duration-150 hover:bg-cp-canvas disabled:cursor-not-allowed disabled:opacity-50';
const linkClass = 'min-h-10 rounded-md bg-transparent px-0 text-[13px] font-medium text-cp-accent hover:underline';
/**
 * One column template for the header and every row (from `lg` up): the table
 * owns the tracks and the header, the list and each row take them over as
 * subgrids, so a label always sits over its values whatever the content.
 */
const TABLE = 'lg:grid lg:grid-cols-[minmax(9rem,2.6fr)_auto_auto_minmax(7rem,1.4fr)_auto] lg:gap-x-5';
const SUBGRID = 'lg:col-span-full lg:grid lg:grid-cols-subgrid';

function chargesBasis(count: number): string {
  return `Based on ${count} ${count === 1 ? 'charge' : 'charges'}`;
}

function flagTone(kind: string): 'accent' | 'loss' {
  return kind === 'charged_after_cancel_plan' ? 'loss' : 'accent';
}

function SeriesRow({
  series,
  visuals,
  flags,
  mainCurrency,
  open,
  onToggle,
  onCancelPlan,
  onShowMerchant,
  onHideSeries,
}: {
  series: RecurringSeries;
  visuals: CategoryVisuals;
  flags: InsightFlag[];
  mainCurrency: string;
  open: boolean;
  onToggle: () => void;
  onCancelPlan: (series: RecurringSeries, planned: boolean) => Promise<void>;
  onShowMerchant: (series: RecurringSeries) => void;
  onHideSeries?: (series: RecurringSeries) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const planned = series.plannedCancel !== null;
  const lapsed = series.status === 'lapsed';
  const money = (value: number) => formatMoney(value, series.currency);
  const panelId = `series-review-${series.id}`;
  const foreign = series.currency !== mainCurrency;

  const changePlan = async (next: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await onCancelPlan(series, next);
    } catch {
      setError(next ? "Couldn't save the cancel plan. Try again." : "Couldn't undo the cancel plan. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li
      id={`series-${series.id}`}
      data-testid={`series-${series.id}`}
      className={`scroll-mt-24 border-b border-cp-border px-4 py-3 last:border-b-0 sm:px-5 lg:items-center ${SUBGRID}`}
    >
      {/* Narrow: a wrapping row. From lg up the cells sit straight in the row's subgrid. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 lg:contents">
        <div data-col="service" className="flex min-w-0 flex-1 basis-[55%] items-center gap-2.5 lg:basis-auto">
          <Logo src={series.logoUrl} name={series.merchant} size="md" />
          <div className="min-w-0">
            <div className="line-clamp-2 break-words text-sm font-medium text-cp-text" title={series.merchant}>
              {displayMerchant(series.merchant)}
            </div>
            <div className="flex min-w-0 items-center gap-1.5 text-xs text-cp-text">
              <CategoryIcon name={visuals.label(series.category)} icon={visuals.icon(series.category)} slot={visuals.slot(series.category)} size="sm" />
              <span className="truncate">{visuals.label(series.category)}</span>
            </div>
            <div className="truncate text-xs text-cp-muted">
              {cadenceLabel(series.cadence)}
              {lapsed ? ` · last charged ${formatShortDate(series.lastCharge.date)}` : ` · next ${formatShortDate(series.expectedNextDate)}`}
              {foreign ? ` · ${formatCurrencyCode(series.currency)}` : ''}
            </div>
            <div className="text-xs text-cp-muted tabular-nums lg:hidden">{money(series.monthlyEquivalent)} a month</div>
          </div>
        </div>
        <div data-col="month" className="hidden whitespace-nowrap text-right text-sm text-cp-text tabular-nums lg:block">
          {money(series.monthlyEquivalent)}
        </div>
        <div data-col="year" className="shrink-0 whitespace-nowrap text-right text-sm font-medium text-cp-text tabular-nums">
          {money(series.yearlyCost)}
          <span className="block text-xs font-normal text-cp-muted lg:hidden">a year</span>
        </div>
        <div data-col="noticed" className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1 lg:w-auto">
          {planned ? <Flag tone="neutral">Planning to cancel</Flag> : null}
          {lapsed ? <Flag tone="gain">Stopped charging</Flag> : null}
          {flags.map((flag) => (
            <Flag key={flag.id} tone={flagTone(flag.kind)}>
              {flagShortLabel(flag)}
            </Flag>
          ))}
          {!planned && !lapsed && flags.length === 0 ? <span className="text-xs text-cp-muted">Steady</span> : null}
          <span className="text-xs text-cp-muted" data-testid="series-basis">
            {chargesBasis(series.chargeCount)}
          </span>
        </div>
        <div data-col="action" className="flex w-full flex-wrap gap-2 lg:w-auto lg:flex-nowrap lg:justify-end">
          <button
            type="button"
            aria-label={`${open ? 'Close' : 'Review'} ${series.merchant}`}
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            onClick={onToggle}
            className={actionClass}
          >
            {open ? 'Close' : 'Review'}
          </button>
          <button
            type="button"
            aria-label={`${planned ? 'Undo cancel plan' : 'Plan to cancel'} ${series.merchant}`}
            aria-pressed={planned}
            disabled={busy}
            onClick={() => void changePlan(!planned)}
            className={actionClass}
          >
            {busy ? 'Saving…' : planned ? 'Undo cancel plan' : 'Plan to cancel'}
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="m-0 mt-2 text-[13px] text-cp-loss lg:col-span-full">
          {error}
        </p>
      ) : null}

      {open ? (
        <div
          id={panelId}
          className="mt-3 rounded-cp border border-cp-border bg-cp-canvas p-3 lg:col-span-full"
          data-testid="series-review"
        >
          <p className="m-0 text-[13px] text-cp-muted">
            {series.amountType === 'variable' ? 'A bill that moves; usually ' : 'Fixed price, now '}
            <span className="text-cp-text tabular-nums">{money(series.typicalAmount)}</span>. {series.chargeCount}{' '}
            {series.chargeCount === 1 ? 'charge' : 'charges'} since {formatShortDate(series.firstChargeDate)} on{' '}
            {series.cardLabel}.
            {series.plannedCancel
              ? ` You marked it to cancel on ${formatShortDate(series.plannedCancel.plannedAt)}; we flag it if it charges again.`
              : ''}
          </p>
          {series.recentCharges.length < series.chargeCount ? (
            <p className="m-0 mt-1 text-xs text-cp-muted">
              The latest {series.recentCharges.length} of {series.chargeCount} are listed.
            </p>
          ) : null}
          <ul className="m-0 mt-2 list-none divide-y divide-cp-border p-0" aria-label={`Recent ${series.merchant} charges`}>
            {series.recentCharges.map((charge, index) => {
              const older = series.recentCharges[index + 1];
              const diff = older ? charge.amount - older.amount : 0;
              return (
                <li key={charge.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-cp-muted">
                    {formatShortDate(charge.date)}
                    {charge.date.slice(0, 4) !== localToday().slice(0, 4) ? `, ${charge.date.slice(0, 4)}` : ''}
                    {charge.pending ? ' · pending' : ''}
                  </span>
                  <span className="text-right tabular-nums text-cp-text">
                    {money(charge.amount)}
                    {Math.abs(diff) >= 0.005 ? (
                      <span className={`ml-2 text-xs ${diff > 0 ? 'text-cp-loss' : 'text-cp-gain'}`}>
                        {diff > 0 ? '+' : '−'}
                        {money(Math.abs(diff))}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 flex flex-wrap items-center gap-x-5">
            <button type="button" onClick={() => onShowMerchant(series)} className={`${linkClass} min-w-0 text-left`}>
              Show {series.merchant} in purchases
            </button>
            {onHideSeries ? (
              <button
                type="button"
                aria-label={`Not a subscription: hide ${series.merchant}`}
                onClick={() => onHideSeries(series)}
                className={linkClass}
              >
                Not a subscription
              </button>
            ) : null}
          </div>
          {onHideSeries ? (
            <p className="m-0 text-xs text-cp-muted">
              We look for charges from one merchant that repeat on a schedule, and can be wrong. &quot;Not a
              subscription&quot; takes it out of this list and its totals; you can bring it back.
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** Next 14 days, one bar per day, with the charges listed underneath (nothing is hover-only). */
function Upcoming({ data, visuals }: { data: RecurringResponse; visuals: CategoryVisuals }) {
  const today = localToday();
  const main = data.upcoming.filter((u) => u.currency === data.currency);
  const total = main.reduce((sum, u) => sum + u.amount, 0);
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i);
    return { date, total: main.filter((u) => u.daysUntil === i).reduce((sum, u) => sum + u.amount, 0) };
  });
  const max = days.reduce((m, d) => Math.max(m, d.total), 0);

  return (
    <div data-testid="upcoming">
      <div className="text-xs font-medium text-cp-muted">
        Charging in the next 14 days{main.length > 0 ? <> · {formatMoney(total, data.currency)}</> : null}
      </div>
      {data.upcoming.length === 0 ? (
        <p className="m-0 mt-2 text-[13px] text-cp-muted">Nothing expected.</p>
      ) : (
        <>
          <div className="mt-2 flex h-11 items-end gap-1" aria-hidden="true">
            {days.map((day) => (
              <span
                key={day.date}
                className={`flex-1 rounded-sm ${day.total > 0 ? 'bg-cp-data-1' : 'bg-cp-border'}`}
                style={{ height: day.total > 0 && max > 0 ? `${Math.max(8, (day.total / max) * 100)}%` : 2 }}
              />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-cp-muted" aria-hidden="true">
            <span>Today</span>
            <span>{formatShortDate(addDays(today, 13))}</span>
          </div>
          <ul className="m-0 mt-2 list-none divide-y divide-cp-border p-0" aria-label="Charges in the next 14 days">
            {data.upcoming.map((u) => (
              <li key={`${u.seriesId}-${u.expectedDate}`} className="flex items-center justify-between gap-3 py-1.5 text-[13px]">
                <CategoryIcon name={visuals.label(u.category)} icon={visuals.icon(u.category)} slot={visuals.slot(u.category)} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-cp-text">{displayMerchant(u.merchant)}</span>
                  <span className="block text-xs text-cp-muted">
                    {formatShortDate(u.expectedDate)} · {daysAway(u.daysUntil)}
                    {u.plannedCancel ? ' · planning to cancel' : ''}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-cp-text">{formatMoney(u.amount, u.currency)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/**
 * Recurring charges and subscriptions: what each costs a month and a year,
 * what we noticed about it, a review of its recent charges, and a "plan to
 * cancel" note (nothing is cancelled anywhere; a later charge raises a flag).
 */
export function SavingsFinder({
  data,
  visuals,
  openSeriesId,
  onToggleSeries,
  onCancelPlan,
  onShowMerchant,
  onHideSeries,
  hiddenSeries = [],
  onRestoreSeries,
  hideError = null,
}: SavingsFinderProps) {
  const { currency, savings } = data;
  const seriesById = new Map(data.recurring.map((s) => [s.id, s]));
  const flagsBySeries = new Map<string, InsightFlag[]>();
  for (const flag of data.flags) {
    if (flag.dismissed || !flag.seriesId) continue;
    flagsBySeries.set(flag.seriesId, [...(flagsBySeries.get(flag.seriesId) ?? []), flag]);
  }
  const active = data.recurring.filter((s) => s.status === 'active' && s.currency === currency);
  const monthly = active.reduce((sum, s) => sum + s.monthlyEquivalent, 0);
  const yearly = active.reduce((sum, s) => sum + s.yearlyCost, 0);
  const lines = savingsLines(data.flags, seriesById, currency);
  const count = data.recurring.length;

  const hidden =
    hiddenSeries.length > 0 || hideError ? (
      <div className="border-t border-cp-border px-4 py-3 text-[13px] text-cp-muted sm:px-5" data-testid="hidden-series">
        {hiddenSeries.length > 0 ? (
          <>
            <p className="m-0" role="status">
              {hiddenSeries.length} hidden as not a subscription, left out of the totals
            </p>
            <ul className="m-0 flex list-none flex-wrap gap-x-5 p-0" aria-label="Hidden as not a subscription">
              {hiddenSeries.map((series) => (
                <li key={series.id} className="flex min-w-0 max-w-full items-center gap-2">
                  <span className="min-w-0 truncate text-cp-text">{displayMerchant(series.merchant)}</span>
                  {onRestoreSeries ? (
                    <button
                      type="button"
                      aria-label={`Show ${series.merchant} again`}
                      onClick={() => onRestoreSeries(series)}
                      className={`${linkClass} shrink-0`}
                    >
                      Show again
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {hideError ? (
          <p className="m-0 text-cp-loss" role="alert">
            {hideError}
          </p>
        ) : null}
      </div>
    ) : null;

  return (
    <section
      id="spending-recurring"
      aria-labelledby="recurring-title"
      data-testid="savings-finder"
      className="min-w-0 scroll-mt-20 overflow-hidden rounded-cp-md border border-cp-border bg-cp-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-cp-border px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 id="recurring-title" className="m-0 text-base font-medium tracking-tight text-cp-text">
            Recurring and subscriptions
          </h2>
          <p className="m-0 mt-0.5 text-[13px] text-cp-muted">
            {count === 0
              ? 'Charges that repeat, found from your purchase history'
              : `${count} ${count === 1 ? 'charge that repeats' : 'charges that repeat'}, found from your purchase history`}
          </p>
        </div>
        {count > 0 ? (
          <dl className="m-0 flex flex-wrap gap-x-6 gap-y-2">
            <div>
              <dt className="text-xs font-medium text-cp-muted">Each month</dt>
              <dd className="m-0 text-xl font-medium text-cp-text tabular-nums" data-testid="recurring-monthly">
                {formatMoney(monthly, currency, { whole: true })}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-cp-muted">Each year</dt>
              <dd className="m-0 text-xl font-medium text-cp-text tabular-nums" data-testid="recurring-yearly">
                {formatMoney(yearly, currency, { whole: true })}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-cp-muted">Flagged to review</dt>
              <dd className="m-0 text-xl font-medium text-cp-text tabular-nums" data-testid="savings-yearly">
                {formatMoney(savings.yearly, savings.currency, { whole: true })}
                <span className="text-sm font-normal text-cp-muted"> / yr</span>
              </dd>
            </div>
          </dl>
        ) : null}
      </div>

      {count === 0 ? (
        <>
          <p className="m-0 px-4 py-5 text-sm text-cp-muted sm:px-5">
            {hiddenSeries.length > 0
              ? 'Nothing else repeats in your purchase history.'
              : 'No repeating charges found yet. A subscription shows up here after a few charges from the same merchant.'}
          </p>
          {hidden}
        </>
      ) : (
        <div className="flex flex-col xl:flex-row">
          <div className="min-w-0 flex-1">
            <div className={TABLE} data-testid="recurring-table">
              <div
                aria-hidden="true"
                data-testid="recurring-header"
                className={`hidden border-b border-cp-border bg-cp-canvas px-5 py-2 text-[11px] font-medium uppercase tracking-[0.05em] text-cp-muted lg:items-center ${SUBGRID}`}
              >
                <span data-col="service">Service</span>
                <span data-col="month" className="text-right">A month</span>
                <span data-col="year" className="text-right">A year</span>
                <span data-col="noticed">What we noticed</span>
                <span data-col="action" className="text-right">Action</span>
              </div>
              <ul className={`m-0 list-none p-0 ${SUBGRID}`} aria-label="Recurring charges">
                {data.recurring.map((series) => (
                  <SeriesRow
                    key={series.id}
                    series={series}
                    visuals={visuals}
                    flags={flagsBySeries.get(series.id) ?? []}
                    mainCurrency={currency}
                    open={openSeriesId === series.id}
                    onToggle={() => onToggleSeries(openSeriesId === series.id ? null : series.id)}
                    onCancelPlan={onCancelPlan}
                    onShowMerchant={onShowMerchant}
                    onHideSeries={onHideSeries}
                  />
                ))}
              </ul>
            </div>
            {hidden}
          </div>

          <aside className="flex min-w-0 flex-col gap-4 border-t border-cp-border px-4 py-4 sm:px-5 xl:w-[17rem] xl:shrink-0 xl:border-l xl:border-t-0">
            <div data-testid="savings-summary">
              <div className="text-xs font-medium text-cp-muted">
                {lines.length > 0 || savings.plannedCancelYearly > 0
                  ? 'Where the flagged amount comes from'
                  : 'Nothing flagged right now'}
              </div>
              {lines.map((line) => (
                <div key={line.key} className="mt-1.5 flex justify-between gap-3 text-[13px]">
                  <span className="min-w-0 text-cp-text">{line.label}</span>
                  <span className="shrink-0 font-medium text-cp-text tabular-nums">
                    {formatMoney(line.amount, currency, { whole: line.per === 'year' })}
                    <span className="font-normal text-cp-muted">{line.per === 'year' ? ' / yr' : ' once'}</span>
                  </span>
                </div>
              ))}
              {savings.oneOff > 0 ? (
                <p className="m-0 mt-2 text-xs text-cp-muted">
                  One-off amounts add up to {formatMoney(savings.oneOff, savings.currency)}.
                </p>
              ) : null}
              {savings.plannedCancelYearly > 0 ? (
                <p className="m-0 mt-2 text-xs text-cp-muted" data-testid="planned-cancel-total">
                  Planned cancellations: {formatMoney(savings.plannedCancelYearly, savings.currency, { whole: true })} a
                  year once they stop.
                </p>
              ) : null}
              {savings.otherCurrencies.length > 0 ? (
                <p className="m-0 mt-2 text-xs text-cp-muted">
                  Not included:{' '}
                  {savings.otherCurrencies
                    .map((o) => `${formatMoney(o.yearly, o.currency, { whole: true })} ${formatCurrencyCode(o.currency)} a year`)
                    .join(', ')}
                  .
                </p>
              ) : null}
            </div>
            <Upcoming data={data} visuals={visuals} />
            <p className="m-0 text-xs text-cp-muted">
              Mark one &quot;Plan to cancel&quot; and we watch for it. Nothing is cancelled for you: if it charges again
              you get a flag here.
            </p>
          </aside>
        </div>
      )}
    </section>
  );
}
