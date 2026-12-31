import { useEffect, useMemo, useState } from 'react';
import { gmailService } from '@/services/gmail';
import { Link } from 'react-router-dom';
import { PageShell } from '@/design/PageShell';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { AppIcon } from '@/design/Icons';
import type {
  CategoryKey,
  CustomCategory,
  LeftOut,
  LeftOutPayee,
  MatchDecision,
  SpendingMatch,
  SpendingMatches,
  SpendingSource,
  TreatAs,
} from '@/features/spending/contract';
import { ApiError } from '@/lib/api/errors';
import { RecentTransactions } from '@/features/spending/RecentTransactions';
import { browserTimeZone, formatAgo, formatMoney } from '@/features/spending/format';
import { hasSpendingData } from '@/features/spending/freshness';
import { createDataColorScale } from '@/design/dataColors';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { CategoryBreakdown } from '@/features/spending/CategoryBreakdown';
import { CategoryDetail } from '@/features/spending/CategoryDetail';
import { ComingUp } from '@/features/spending/ComingUp';
import { downloadPurchasesCsv } from '@/features/spending/exportPurchasesCsv';
import { Segmented } from '@/design/Segmented';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { DailySpendChart } from '@/features/spending/DailySpendChart';
import { DateRangeControl } from '@/features/spending/DateRangeControl';
import { LeftOutPanel } from '@/features/spending/LeftOutPanel';
import { MatchesPanel } from '@/features/spending/MatchesPanel';
import { Logo } from '@/design/Logo';
import { useInstitutionLogos } from '@/features/connections/useInstitutionLogos';
import { MoneyInPanel } from '@/features/spending/MoneyInPanel';
import { useAskAiItems } from '@/features/chat/session/askAi';
import type { PeriodSelection, RecurringSeries } from '@/features/spending/periodContract';
import { PurchasesFrame } from '@/features/spending/PurchasesFrame';
import { SavingsFinder } from '@/features/spending/SavingsFinder';
import { SpendingHeadline } from '@/features/spending/SpendingHeadline';
import {
  flagsToInsights,
  notSubscriptionKey,
  withoutHiddenSeries,
  type FlagActions,
} from '@/features/spending/spendingInsights';
import { useInsightPreferences } from '@/hooks/useInsightPreferences';
import { buildSpendingFactPack } from '@/features/spending/spendingFactPack';
import { mergeSmartInsights } from '@/features/insights/smartInsights';
import { useSmartInsights } from '@/features/insights/useSmartInsights';
import {
  DEFAULT_SELECTION,
  displayCategoryLabel,
  formatRange,
  viewFromPeriod,
  viewFromSummary,
  PRESET_LABELS,
} from '@/features/spending/spendingView';
import { usePurchaseList, type PurchaseFocus } from '@/features/spending/usePurchaseList';
import { useRecurring, useSpendingMonthly, useSpendingPeriod } from '@/features/spending/useSpendingPeriod';
import { SectionCard } from '@/features/spending/SectionCard';
import { WorthALook } from '@/features/spending/WorthALook';
import { spendingPeriodService } from '@/services/spendingPeriod';
import { useSpendingSummary } from '@/features/spending/useSpendingSummary';
import { spendingService } from '@/services/spending';
import { formatCurrencyCode } from '@/utils/labels';

/** User-facing text for a failed "New category". */
function createCategoryError(error: unknown, label: string): string {
  if (error instanceof ApiError && error.status === 409) return `"${label}" already exists.`;
  if (error instanceof ApiError && error.status === 400) {
    return 'Use 1 to 40 characters with at least one letter or digit (limit 50 categories).';
  }
  return `Couldn't add "${label}". Try again.`;
}

/** The user's own categories with a Remove button each. */
function CustomCategoryList({
  categories,
  onRemove,
}: {
  categories: readonly CustomCategory[];
  onRemove: (category: CustomCategory) => Promise<void>;
}) {
  const [removing, setRemoving] = useState<string | null>(null);
  if (categories.length === 0) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-cp-muted" data-testid="custom-categories">
      <span>Your categories:</span>
      {categories.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1 rounded border border-cp-border px-2 py-0.5 text-cp-text">
          {c.label}
          <button
            type="button"
            aria-label={`Remove category ${c.label}`}
            title="Remove. Its purchases go back to automatic categories."
            disabled={removing !== null}
            onClick={() => {
              setRemoving(c.key);
              void onRemove(c).finally(() => setRemoving(null));
            }}
            className="text-cp-muted hover:text-cp-loss disabled:opacity-50"
          >
            ×
          </button>
        </span>
      ))}
    </div>
  );
}

function sourceLine(source: SpendingSource, now: number): string {
  // Only a bank linked through Plaid is named with it; email alerts and any later source keep their own name.
  const name = source.source === 'plaid' ? `${source.institution} (Plaid)` : source.institution;
  if (source.status === 'login_required') return `${name}: reconnect needed`;
  if (source.status === 'error') return `${name}: last sync failed`;
  return `${name}: synced ${formatAgo(source.lastSyncAt, now)}`;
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

type SpendingTab = 'activity' | 'recurring' | 'review';
const TAB_NAMES: Record<SpendingTab, string> = { activity: 'Activity', recurring: 'Recurring', review: 'To review' };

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
  const [pickedTab, setTab] = useState<SpendingTab>('activity');
  const tab: SpendingTab = pickedTab === 'recurring' && recurring.missing ? 'activity' : pickedTab;
  // Month-by-month totals: an open category shows them, and the insights are worded from them.
  const monthly = useSpendingMonthly(true);
  const preferences = useInsightPreferences();
  // Bank and card issuer logos, from the connections catalog; the initial shows until (or unless) it loads.
  const institutionLogo = useInstitutionLogos();
  /** Categories in the order first seen, so a category keeps its colour when the range changes. */
  const [categoryOrder, setCategoryOrder] = useState<string[]>([]);
  // Insight sentences are built here as text: build them again when "hide amounts" flips.
  useAmountsHidden();
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  /** null: not loaded, or the backend doesn't offer payee choices yet. */
  const [leftOut, setLeftOut] = useState<LeftOut | null>(null);
  /** null: not loaded, or the backend doesn't offer matches yet. */
  const [matches, setMatches] = useState<SpendingMatches | null>(null);
  const loadLeftOut = (signal?: AbortSignal) =>
    spendingService
      .listLeftOut(signal)
      .then((list) => {
        if (!signal?.aborted) setLeftOut(list);
      })
      .catch(() => undefined);
  const loadMatches = (signal?: AbortSignal) =>
    spendingService
      .listMatches(signal)
      .then((list) => {
        if (!signal?.aborted) setMatches(list);
      })
      .catch(() => undefined);
  useEffect(() => {
    const ctrl = new AbortController();
    void loadLeftOut(ctrl.signal);
    void loadMatches(ctrl.signal);
    return () => ctrl.abort();
  }, []);

  /** Reload everything on the page. */
  const refetch = async () => {
    await Promise.all([refetchSummary(), period.refetch(), recurring.refetch(), loadLeftOut(), loadMatches()]);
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

  const [categoryMessage, setCategoryMessage] = useState<string | null>(null);
  const [recategorizing, setRecategorizing] = useState(false);

  const handleCategoryChange = async (merchant: string, category: CategoryKey) => {
    await spendingService.setMerchantCategory(merchant, category);
    await refetch();
  };

  const handleMarkPayee = async (payee: string, direction: LeftOutPayee['direction'], treatAs: TreatAs) => {
    await spendingService.setPayeeTreatment(payee, direction, treatAs);
    await refetch();
  };

  const handleNotTransaction = async (transactionId: string) => {
    await gmailService.markGmailNotTransaction(transactionId);
    await refetch();
  };

  const handleDecideMatch = async (match: SpendingMatch, decision: MatchDecision) => {
    await spendingService.decideMatch(match, decision);
    await refetch();
  };

  const handleCreateCategory = async (label: string): Promise<CustomCategory> => {
    try {
      return await spendingService.createCategory(label);
    } catch (error) {
      throw new Error(createCategoryError(error, label));
    }
  };

  const handleRemoveCategory = async (category: CustomCategory) => {
    setCategoryMessage(null);
    try {
      const res = await spendingService.deleteCategory(category.key);
      setCategoryMessage(
        `Removed ${category.label}. ${res.moved} ${res.moved === 1 ? 'purchase went' : 'purchases went'} back to automatic categories.`,
      );
      await refetch();
    } catch {
      setCategoryMessage(`Couldn't remove ${category.label}. Try again.`);
    }
  };

  const handleRecategorize = async () => {
    setRecategorizing(true);
    setCategoryMessage(null);
    try {
      const res = await spendingService.recategorize();
      setCategoryMessage(
        res.updated === 0
          ? 'Categories are up to date.'
          : `Updated ${res.updated} ${res.updated === 1 ? 'purchase' : 'purchases'}.`,
      );
      await refetch();
    } catch {
      setCategoryMessage("Couldn't re-run categories. Try again.");
    } finally {
      setRecategorizing(false);
    }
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

  // What Ask AI is told this page shows: names only, the assistant looks the numbers up itself.
  useAskAiItems([
    { label: 'Section', value: TAB_NAMES[tab] },
    {
      label: 'Period',
      value: selection.preset === 'custom' ? `${selection.from} to ${selection.to}` : PRESET_LABELS[selection.preset],
    },
    category !== null && { label: 'Category', value: visuals.label(category) ?? category },
  ]);

  const list = usePurchaseList({
    transactions: view?.transactions ?? NO_TRANSACTIONS,
    category,
    focus,
    categoryLabel: visuals.label,
    selectableCategories: summary?.customCategories,
  });

  /** Open (or close) a category: its detail and only its purchases. A merchant picked inside another one is let go. */
  const openCategory = (next: string | null) => {
    setCategory(next);
    setFocus((current) => (current?.kind === 'merchant' ? null : current));
  };

  const flagActions: FlagActions = {
    showSeries: (seriesId) => {
      setTab('recurring');
      setOpenSeriesId(seriesId);
      scrollToElement(`series-${seriesId}`);
    },
    showTransactions: (ids, label) => {
      setCategory(null);
      setTab('activity');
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
      setTab('activity');
      setFocus({ kind: 'merchant', merchantKey, label });
      scrollToElement('spending-purchases');
    },
    showCategory: (key, range) => {
      setTab('activity');
      setFocus(null);
      setCategory(key);
      if (range && !period.missing) setSelection({ preset: 'custom', from: range.from, to: range.to });
      scrollToElement('spending-purchases');
    },
  };

  // Series marked "Not a subscription" (saved with the dismissed insights) leave the list, its totals and the insights.
  const shownRecurring = useMemo(
    () => (recurring.data ? withoutHiddenSeries(recurring.data, preferences.dismissed) : null),
    [recurring.data, preferences.dismissed],
  );
  const seriesById = new Map((shownRecurring?.data.recurring ?? []).map((s) => [s.id, s]));
  const ruleInsights = shownRecurring
    ? flagsToInsights(shownRecurring.data.flags, { actions: flagActions, seriesById, categoryLabel: visuals.label })
    : [];
  // Facts for the AI wording. They describe now, so they are only built while the page shows the current month;
  // on another range the last answer stays.
  const onThisMonth = selection.preset === 'this_month' && period.data?.preset === 'this_month';
  const recurringFacts = shownRecurring?.data ?? null;
  const thisMonthFacts = onThisMonth ? period.data : null;
  const labelOf = visuals.label;
  const factPack = useMemo(
    () =>
      onThisMonth && recurringFacts
        ? buildSpendingFactPack({ recurring: recurringFacts, monthly, thisMonth: thisMonthFacts, categoryLabel: labelOf })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- labelOf: a new function each render over the same category names
    [onThisMonth, recurringFacts, monthly, thisMonthFacts],
  );
  // AI-written insights first, then the flags they do not cover. Without an answer: the flags, as before.
  const insights = mergeSmartInsights(ruleInsights, useSmartInsights('spending', factPack), period.data?.currency ?? shownRecurring?.data.currency ?? 'USD');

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

  const recurringCount = shownRecurring?.data.recurring.length ?? 0;
  const reviewCount = matches?.suggested.length ?? 0;
  const tabOptions: { value: SpendingTab; label: string }[] = [
    { value: 'activity', label: 'Activity' },
    // Without the recurring endpoint there is nothing to put on that tab.
    ...(recurring.missing
      ? []
      : [{ value: 'recurring' as const, label: recurringCount > 0 ? `Recurring · ${recurringCount}` : 'Recurring' }]),
    { value: 'review', label: reviewCount > 0 ? `To review · ${reviewCount}` : 'To review' },
  ];

  return (
    <PageShell
      title="Spending"
      description="Across your cards and bank accounts. Transfers between your own accounts and card payments aren't counted."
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
                    <Logo src={institutionLogo(s.institution)} name={s.institution} size="xs" />
                    {sourceLine(s, now)}
                  </li>
                ))}
                {summary.lastTransactionAt ? (
                  <li data-testid="last-purchase">Last purchase {formatAgo(summary.lastTransactionAt, now)}</li>
                ) : null}
              </ul>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <Segmented<SpendingTab>
                ariaLabel="Spending sections"
                value={tab}
                onChange={setTab}
                options={tabOptions}
              />
              {!period.missing ? (
                <DateRangeControl
                  selection={selection}
                  onChange={setSelection}
                  period={view.period}
                  previous={view.previous}
                  loading={period.loading}
                />
              ) : null}
            </div>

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

            {tab === 'activity' ? (
              <>
                <SpendingHeadline
                  view={view}
                  dayByDay={
                    <DailySpendChart
                      key={`${view.daily[0]?.date ?? ''}:${view.daily.length}`}
                      view={view}
                      visuals={visuals}
                      category={category}
                    />
                  }
                />

                <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
                  <PurchasesFrame
                    list={list}
                    currency={view.currency}
                    total={view.transactions.length}
                    visuals={visuals}
                    categories={filterCategories}
                    category={category}
                    onCategoryChange={openCategory}
                    focus={focus}
                    onClearFocus={() => setFocus(null)}
                    rangeLabel={view.period ? formatRange(view.period.from, view.period.to) : null}
                    partialNote={partialNote}
                    institutionLogo={institutionLogo}
                    cards={view.byCard}
                    onExport={() => downloadPurchasesCsv(list.matching, view.currency, visuals.label)}
                    detail={
                      category ? (
                        <CategoryDetail
                          key={category}
                          category={category}
                          visuals={visuals}
                          currency={view.currency}
                          total={view.byCategory.find((row) => row.category === category)?.total ?? 0}
                          periodSpend={view.spend}
                          periodLabel={view.headlineLabel}
                          transactions={view.transactions}
                          monthly={monthly}
                          merchantKey={focus?.kind === 'merchant' ? focus.merchantKey : null}
                          onMerchant={(merchantKey, label) =>
                            setFocus(merchantKey === null ? null : { kind: 'merchant', merchantKey, label })
                          }
                          onClear={() => openCategory(null)}
                        />
                      ) : null
                    }
                  >
                    <div className="-mt-2 mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-cp-muted">
                      <p>Changing a category applies to every purchase from that merchant, now and later.</p>
                      <button
                        type="button"
                        onClick={() => void handleRecategorize()}
                        disabled={recategorizing}
                        title="Re-check purchases you haven't categorized yourself against the latest rules"
                        className="inline-flex min-h-10 items-center font-medium text-cp-accent hover:opacity-80 disabled:opacity-50 md:min-h-0"
                      >
                        {recategorizing ? 'Re-running…' : 'Re-run auto categories'}
                      </button>
                    </div>
                    {categoryMessage ? (
                      <p className="mb-3 text-xs text-cp-muted" role="status">
                        {categoryMessage}
                      </p>
                    ) : null}
                    <RecentTransactions
                      transactions={list.rows}
                      currency={summary.currency}
                      onCategoryChange={handleCategoryChange}
                      onNotSpending={leftOut ? (merchant, direction) => handleMarkPayee(merchant, direction, 'leave_out') : undefined}
                      customCategories={summary.customCategories}
                      onCreateCategory={handleCreateCategory}
                      onNotTransaction={handleNotTransaction}
                    />
                    <CustomCategoryList
                      categories={summary.customCategories ?? []}
                      onRemove={handleRemoveCategory}
                    />
                  </PurchasesFrame>

                  <aside className="flex min-w-0 flex-col gap-4" aria-label="Spending at a glance">
                    {insights.length > 0 ? <WorthALook insights={insights} variant="rows" /> : null}
                    <SectionCard
                      title="By category"
                      note={view.byCategory.length > 0 ? 'Pick one to open it' : undefined}
                    >
                      <CategoryBreakdown
                        items={view.byCategory}
                        currency={view.currency}
                        visuals={visuals}
                        compareLabel={view.compareLabel}
                        selected={category}
                        onSelect={openCategory}
                        limit={5}
                      />
                    </SectionCard>
                    {shownRecurring ? (
                      <ComingUp
                        upcoming={shownRecurring.data.upcoming}
                        currency={view.currency}
                        onSeeRecurring={() => setTab('recurring')}
                      />
                    ) : null}
                  </aside>
                </div>
              </>
            ) : null}

            {tab === 'recurring' ? (
              shownRecurring ? (
                <SavingsFinder
                  data={shownRecurring.data}
                  hiddenSeries={shownRecurring.hidden}
                  onHideSeries={(series) => {
                    setOpenSeriesId(null);
                    // The server leaves a marked series out of its lists and totals: pick up its view.
                    void preferences.dismiss(notSubscriptionKey(series.id)).then(() => recurring.refetch());
                  }}
                  onRestoreSeries={(series) =>
                    void preferences.restore(notSubscriptionKey(series.id)).then(() => recurring.refetch())
                  }
                  hideError={preferences.error}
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
              ) : (
                <div className="flex justify-center py-16">
                  <LoadingSpinner />
                </div>
              )
            ) : null}

            {tab === 'review' ? (
              <>
                {matches && matches.suggested.length + matches.matched.length > 0 ? (
                  <SectionCard title="Matched transactions">
                    <MatchesPanel matches={matches} onDecide={handleDecideMatch} />
                  </SectionCard>
                ) : null}

                {view.moneyIn ? (
                  <SectionCard title={view.mode === 'legacy' ? 'Money in this month' : 'Money in'}>
                    <MoneyInPanel
                      moneyIn={view.moneyIn}
                      currency={view.currency}
                      onNotIncome={leftOut ? (payee) => handleMarkPayee(payee, 'credit', 'leave_out') : undefined}
                      onRefund={leftOut ? (payee) => handleMarkPayee(payee, 'credit', 'refund') : undefined}
                    />
                  </SectionCard>
                ) : null}

                {leftOut ? (
                  <SectionCard title="Not counted">
                    <LeftOutPanel leftOut={leftOut} onMark={handleMarkPayee} />
                  </SectionCard>
                ) : null}

                {!view.moneyIn && !leftOut && !(matches && matches.suggested.length + matches.matched.length > 0) ? (
                  <p className="text-sm text-cp-muted">Nothing to review.</p>
                ) : null}
              </>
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
