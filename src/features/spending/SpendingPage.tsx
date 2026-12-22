import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageShell } from '@/design/PageShell';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { AppIcon } from '@/design/Icons';
import type { SpendingCategory, SpendingSource } from '@/features/spending/contract';
import { RecentTransactions } from '@/features/spending/RecentTransactions';
import { browserTimeZone, formatAgo, formatMoney } from '@/features/spending/format';
import { hasSpendingData } from '@/features/spending/freshness';
import { createDataColorScale } from '@/design/dataColors';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { CategoryBreakdown } from '@/features/spending/CategoryBreakdown';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { DailySpendChart } from '@/features/spending/DailySpendChart';
import { DateRangeControl } from '@/features/spending/DateRangeControl';
import { MoneyInPanel } from '@/features/spending/MoneyInPanel';
import type { PeriodSelection, RecurringSeries } from '@/features/spending/periodContract';
import { PurchasesFrame } from '@/features/spending/PurchasesFrame';
import { SavingsFinder } from '@/features/spending/SavingsFinder';
import { SpendingHeadline } from '@/features/spending/SpendingHeadline';
import { flagsToInsights, type FlagActions } from '@/features/spending/spendingInsights';
import {
  DEFAULT_SELECTION,
  displayCategoryLabel,
  formatRange,
  viewFromPeriod,
  viewFromSummary,
} from '@/features/spending/spendingView';
import { CardSplit, TopMerchants } from '@/features/spending/TopMerchants';
import { usePurchaseList, type PurchaseFocus } from '@/features/spending/usePurchaseList';
import { useRecurring, useSpendingPeriod } from '@/features/spending/useSpendingPeriod';
import { SectionCard } from '@/features/spending/SectionCard';
import { WorthALook } from '@/features/spending/WorthALook';
import { spendingPeriodService } from '@/services/spendingPeriod';
import { useSpendingSummary } from '@/features/spending/useSpendingSummary';
import { spendingService } from '@/services/spending';
import { formatCurrencyCode } from '@/utils/labels';

function sourceLine(source: SpendingSource, now: number): string {
  if (source.status === 'login_required') return `${source.institution} (Plaid): reconnect needed`;
  if (source.status === 'error') return `${source.institution} (Plaid): last sync failed`;
  return `${source.institution} (Plaid): synced ${formatAgo(source.lastSyncAt, now)}`;
}

/**
 * Spending dashboard: where the money went in the chosen period against the one before it,
 * by category, merchant and account, plus recurring charges and the things worth a look.
 * Data comes from Plaid transactions on cards and chequing/savings accounts, refreshed a few times a day.
 *
 * `GET /spending/period` and `GET /spending/recurring` may not be deployed: without the first the
 * page draws this month from `GET /spending/summary`; without the second the recurring and
 * insight sections are left out.
 */
const NO_TRANSACTIONS: never[] = [];

function scrollToElement(id: string) {
  // After the state change that reveals or filters the target has rendered.
  window.setTimeout(() => {
    const element = document.getElementById(id);
    if (!element || typeof element.scrollIntoView !== 'function') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    element.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }, 0);
}

export default function SpendingPage() {
  const { summary, loading, error, refetch: refetchSummary } = useSpendingSummary();
  const [selection, setSelection] = useState<PeriodSelection>(DEFAULT_SELECTION);
  const period = useSpendingPeriod(selection);
  const recurring = useRecurring();
  /** Category picked in the breakdown: filters the chart and the purchase list. */
  const [category, setCategory] = useState<string | null>(null);
  const [focus, setFocus] = useState<PurchaseFocus | null>(null);
  const [openSeriesId, setOpenSeriesId] = useState<string | null>(null);
  /** Categories in the order first seen, so a category keeps its colour when the range changes. */
  const [categoryOrder, setCategoryOrder] = useState<string[]>([]);
  // Insight sentences are built here as text: build them again when "hide amounts" flips.
  useAmountsHidden();
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  /** Reload everything on the page. */
  const refetch = async () => {
    await Promise.all([refetchSummary(), period.refetch(), recurring.refetch()]);
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await spendingService.syncSpendingTransactions();
      setSyncMessage(`Synced: ${res.added} new, ${res.modified} updated, ${res.removed} removed.`);
      await refetch();
    } catch {
      setSyncMessage("Sync didn't finish. Your bank may be slow; try again later.");
    } finally {
      setSyncing(false);
    }
  };

  const handleCategoryChange = async (merchant: string, category: SpendingCategory) => {
    await spendingService.setMerchantCategory(merchant, category);
    await refetch();
  };

  const actions = (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={syncing}
        icon={<AppIcon name="sync" size={16} />}
        onClick={() => void handleSync()}
      >
        Sync now
      </Button>
      <Link
        to="/connections"
        className="inline-flex items-center gap-2 rounded-cp border border-cp-border px-3 py-1.5 text-sm font-medium text-cp-text transition-colors hover:bg-cp-canvas"
      >
        <AppIcon name="brokers" size={16} />
        Manage accounts
      </Link>
    </>
  );

  const view = useMemo(() => {
    if (!summary) return null;
    if (period.data) return viewFromPeriod(period.data, summary);
    // First load of the period: wait for it rather than flash the fallback.
    if (period.loading) return null;
    return viewFromSummary(summary);
  }, [summary, period.data, period.loading]);

  const unseen = (view?.byCategory ?? []).map((c) => c.category).filter((key) => !categoryOrder.includes(key));
  if (unseen.length > 0) setCategoryOrder([...categoryOrder, ...unseen]);

  const viewCustom = view?.customCategories;
  const recurringCustom = recurring.data?.customCategories;
  const visuals = useMemo<CategoryVisuals>(() => {
    const scale = createDataColorScale(categoryOrder);
    const custom = [...(viewCustom ?? []), ...(recurringCustom ?? [])];
    return {
      slot: (key) => scale.slot(key),
      label: (key) => displayCategoryLabel(key, custom),
    };
  }, [categoryOrder, viewCustom, recurringCustom]);

  const list = usePurchaseList({
    transactions: view?.transactions ?? NO_TRANSACTIONS,
    category,
    focus,
    categoryLabel: visuals.label,
  });

  const flagActions: FlagActions = {
    showSeries: (seriesId) => {
      setOpenSeriesId(seriesId);
      scrollToElement(`series-${seriesId}`);
    },
    showTransactions: (ids, label) => {
      setCategory(null);
      setFocus({ kind: 'transactions', ids, label });
      // Charges outside the range on screen: widen it so they can be listed.
      const onScreen = view?.transactions.some((tx) => ids.includes(tx.id)) ?? false;
      if (!onScreen && !period.missing && selection.preset !== 'last_90_days') {
        setSelection({ preset: 'last_90_days' });
      }
      scrollToElement('spending-purchases');
    },
    showMerchant: (merchantKey, label) => {
      setCategory(null);
      setFocus({ kind: 'merchant', merchantKey, label });
      scrollToElement('spending-purchases');
    },
    showCategory: (key, range) => {
      setFocus(null);
      setCategory(key);
      if (range && !period.missing) setSelection({ preset: 'custom', from: range.from, to: range.to });
      scrollToElement('spending-purchases');
    },
  };

  const seriesById = new Map((recurring.data?.recurring ?? []).map((s) => [s.id, s]));
  const insights = recurring.data
    ? flagsToInsights(recurring.data.flags, { actions: flagActions, seriesById, categoryLabel: visuals.label })
    : [];

  const handleCancelPlan = async (series: RecurringSeries, planned: boolean) => {
    const res = await spendingPeriodService.setCancelPlan(series.id, planned, browserTimeZone());
    recurring.update((current) => {
      const next = current.recurring.map((s) => (s.id === res.seriesId ? { ...s, plannedCancel: res.plannedCancel } : s));
      return {
        ...current,
        recurring: next,
        upcoming: current.upcoming.map((u) =>
          u.seriesId === res.seriesId ? { ...u, plannedCancel: res.plannedCancel !== null } : u,
        ),
        savings: {
          ...current.savings,
          plannedCancelYearly: next
            .filter((s) => s.plannedCancel !== null && s.status === 'active' && s.currency === current.savings.currency)
            .reduce((sum, s) => sum + s.yearlyCost, 0),
        },
      };
    });
    // The flags and the savings summary depend on the plan; pick up the server's view quietly.
    void recurring.refetch();
  };

  const filterCategories = view
    ? [...new Set([...view.byCategory.filter((c) => c.count > 0).map((c) => c.category), ...(category ? [category] : [])])]
    : [];
  const partialNote = !view?.transactionsPartial
    ? null
    : view.mode === 'legacy'
      ? 'These are your most recent purchases; search and filters cover these only.'
      : 'This range has more purchases than can be listed, so the newest are here. The totals above cover all of them.';

  return (
    <PageShell
      title="Spending"
      description="Where your money is going, across your cards and bank accounts. Transfers and card payments aren't counted. Data can be a few hours behind your bank."
      actions={actions}
    >
      <div className="space-y-6">
        {syncMessage ? (
          <p className="text-sm text-cp-muted" role="status">
            {syncMessage}
          </p>
        ) : null}

        {error ? (
          <Alert
            muted
            withIcon
            action={
              <button
                type="button"
                onClick={() => void refetch()}
                className="text-sm text-cp-accent hover:opacity-80 font-medium mt-1"
              >
                Try again
              </button>
            }
          >
            {error}
          </Alert>
        ) : null}

        {(loading && !summary) || (summary && hasSpendingData(summary) && !view) ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner />
          </div>
        ) : null}

        {summary && !hasSpendingData(summary) ? (
          <div className="bg-cp-card border border-cp-border rounded-cp-md" data-testid="spending-empty">
            <EmptyState
              iconName="receipt"
              title="No spending yet"
              description="Link a bank account or credit card on Connections to see today's, this week's and this month's spending by category."
            />
            <div className="pb-8 text-center">
              <Link
                to="/connections?add=1"
                className="inline-flex min-h-10 items-center text-sm font-medium text-cp-accent hover:opacity-80"
              >
                Add an account
              </Link>
            </div>
          </div>
        ) : null}

        {summary && hasSpendingData(summary) && view ? (
          <>
            {summary.sources.length > 0 || summary.lastTransactionAt ? (
              <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-cp-muted" aria-label="Data sources">
                {summary.sources.map((s) => (
                  <li key={`${s.source}-${s.institution}`} className="flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className={`inline-block w-1.5 h-1.5 rounded-full ${
                        s.status === 'ok' ? 'bg-cp-gain' : 'bg-cp-loss'
                      }`}
                    />
                    {sourceLine(s, now)}
                  </li>
                ))}
                {summary.lastTransactionAt ? (
                  <li data-testid="last-purchase">Last purchase {formatAgo(summary.lastTransactionAt, now)}</li>
                ) : null}
              </ul>
            ) : null}

            {!period.missing ? (
              <DateRangeControl
                selection={selection}
                onChange={setSelection}
                period={view.period}
                previous={view.previous}
                loading={period.loading}
              />
            ) : null}

            {period.error ? (
              <Alert
                muted
                withIcon
                action={
                  <button
                    type="button"
                    onClick={() => void period.refetch()}
                    className="text-sm text-cp-accent hover:opacity-80 font-medium mt-1"
                  >
                    Try again
                  </button>
                }
              >
                {period.error}
                {view.mode === 'legacy' ? ' Showing this month in the meantime.' : ''}
              </Alert>
            ) : null}

            <SpendingHeadline view={view} />

            {insights.length > 0 ? <WorthALook insights={insights} /> : null}

            <div className="grid gap-6 lg:grid-cols-2">
              <SectionCard
                title="By category"
                note={view.byCategory.length > 0 ? 'Pick one to filter the chart and the purchases' : undefined}
              >
                <CategoryBreakdown
                  items={view.byCategory}
                  currency={view.currency}
                  visuals={visuals}
                  compareLabel={view.compareLabel}
                  selected={category}
                  onSelect={setCategory}
                />
              </SectionCard>
              <SectionCard title={view.mode === 'legacy' ? 'Last 30 days' : 'Day by day'}>
                <DailySpendChart
                  key={`${view.daily[0]?.date ?? ''}:${view.daily.length}`}
                  view={view}
                  visuals={visuals}
                  category={category}
                />
              </SectionCard>
            </div>

            {recurring.data ? (
              <SavingsFinder
                data={recurring.data}
                openSeriesId={openSeriesId}
                onToggleSeries={setOpenSeriesId}
                onCancelPlan={handleCancelPlan}
                onShowMerchant={(series) => flagActions.showMerchant(series.merchantKey, series.merchant)}
              />
            ) : recurring.error ? (
              <p className="text-sm text-cp-muted" role="status" data-testid="recurring-error">
                {recurring.error}{' '}
                <button
                  type="button"
                  onClick={() => void recurring.refetch()}
                  className="font-medium text-cp-accent hover:opacity-80"
                >
                  Try again
                </button>
              </p>
            ) : null}

            {view.byMerchant.length > 0 || view.byCard.length > 0 ? (
              <div className="grid gap-6 lg:grid-cols-2">
                {view.byMerchant.length > 0 ? (
                  <SectionCard title="Where it goes most" note="Pick a merchant to see its purchases">
                    <TopMerchants
                      merchants={view.byMerchant}
                      currency={view.currency}
                      visuals={visuals}
                      compareLabel={view.compareLabel}
                      onSelect={(merchant) => flagActions.showMerchant(merchant.merchantKey, merchant.merchant)}
                    />
                  </SectionCard>
                ) : null}
                {view.byCard.length > 0 ? (
                  <SectionCard title="By card and account">
                    <CardSplit cards={view.byCard} currency={view.currency} />
                  </SectionCard>
                ) : null}
              </div>
            ) : null}

            <PurchasesFrame
              list={list}
              currency={view.currency}
              total={view.transactions.length}
              visuals={visuals}
              categories={filterCategories}
              category={category}
              onCategoryChange={setCategory}
              focus={focus}
              onClearFocus={() => setFocus(null)}
              rangeLabel={view.period ? formatRange(view.period.from, view.period.to) : null}
              partialNote={partialNote}
            >
              <p className="-mt-2 mb-3 text-xs text-cp-muted">
                Changing a category applies to every purchase from that merchant.
              </p>
              <RecentTransactions
                transactions={list.rows}
                currency={summary.currency}
                onCategoryChange={handleCategoryChange}
              />
            </PurchasesFrame>

            {view.moneyIn ? (
              <SectionCard title={view.mode === 'legacy' ? 'Money in this month' : 'Money in'}>
                <MoneyInPanel moneyIn={view.moneyIn} currency={view.currency} />
              </SectionCard>
            ) : null}

            {view.otherCurrencies.length > 0 ? (
              <p className="text-xs text-cp-muted" data-testid="other-currencies">
                Not included above:{' '}
                {view.otherCurrencies
                  .map((o) => `${formatMoney(o.spend, o.currency)} ${formatCurrencyCode(o.currency)}`)
                  .join(', ')}{' '}
                {view.mode === 'legacy' ? 'this month' : 'in this period'} in other currencies.
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </PageShell>
  );
}
