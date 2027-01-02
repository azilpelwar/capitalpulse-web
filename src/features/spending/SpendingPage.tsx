import { useEffect, useMemo, useState } from 'react';
import { gmailService } from '@/services/gmail';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { PageShell } from '@/design/PageShell';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { AppIcon } from '@/design/Icons';
import { browserTimeZone, formatAgo, formatDayAgo, formatMoney, formatShortDate } from '@/features/spending/format';
import { hasSpendingData, sourcesNeedingAttention } from '@/features/spending/freshness';
import { ALL_PEOPLE } from '@/features/spending/contract';
import type {
  CategoryKey,
  CustomCategory,
  LeftOut,
  MatchDecision,
  SpendingMatch,
  SpendingMatches,
  SpendingSource,
} from '@/features/spending/contract';
import { ApiError } from '@/lib/api/errors';
import { createDataColorScale } from '@/design/dataColors';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { CategoryDetail } from '@/features/spending/CategoryDetail';
import { ComingUp } from '@/features/spending/ComingUp';
import { Segmented } from '@/design/Segmented';
import { Select } from '@/design/Select';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { MatchesPanel } from '@/features/spending/MatchesPanel';
import { Logo } from '@/design/Logo';
import { useInstitutionLogos } from '@/features/connections/useInstitutionLogos';
import { useAskAiItems } from '@/features/chat/session/askAi';
import type { PeriodSelection, RecurringSeries } from '@/features/spending/periodContract';
import { SavingsFinder } from '@/features/spending/SavingsFinder';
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
import { categoryIcon } from '@/features/spending/categories';
import {
  displayCategoryLabel,
  localToday,
  selectionTitle,
  viewFromPeriod,
  viewFromSummary,
} from '@/features/spending/spendingView';
import { useRecurring, useSpendingMonthly, useSpendingPeriod, useSpendingReview } from '@/features/spending/useSpendingPeriod';
import { AccountFilter, AccountsLeftOut } from '@/features/spending/AccountFilter';
import { useExcludedAccounts } from '@/features/spending/useExcludedAccounts';
import { NeedsAnswer } from '@/features/spending/NeedsAnswer';
import { PeriodPicker } from '@/features/spending/PeriodPicker';
import { IncomeSources } from '@/features/spending/IncomeSources';
import { InvestmentsCard } from '@/features/spending/InvestmentsCard';
import { OverviewFigures } from '@/features/spending/OverviewFigures';
import { lateStatements } from '@/features/spending/overviewMath';
import { TopSpending } from '@/features/spending/TopSpending';
import { SpendingTrend } from '@/features/spending/SpendingTrend';
import { ChangeNote } from '@/features/spending/ChangeNote';
import { changeCovers, TREAT_AS_WORDS, withChange } from '@/features/spending/countsAs';
import type { Attention, BulkRequest, BulkResult, CountsAsRequest, SpendingTransactionItem, UnnamedPayment } from '@/features/spending/transactionContract';
import { TransactionDetails, type TransactionActions } from '@/features/spending/TransactionDetails';
import { applyFilters, fromAddress, NO_FILTERS, toAddress, toQuery, type PageTab as SpendingTab, type TransactionFilters } from '@/features/spending/transactionFilters';
import { TransactionRow } from '@/features/spending/TransactionRow';
import { TransactionsPanel } from '@/features/spending/TransactionsPanel';
import { useSettled, useTransactions } from '@/features/spending/useTransactions';
import { spendingTransactionsService } from '@/services/spendingTransactions';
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
  /** The one asked about: removing it can't be undone. */
  const [asking, setAsking] = useState<CustomCategory | null>(null);
  if (categories.length === 0) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-cp-muted" data-testid="custom-categories">
      <span>Your categories:</span>
      {categories.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1 rounded border border-cp-border pl-2 text-cp-text">
          {c.label}
          <button
            type="button"
            aria-label={`Remove category ${c.label}`}
            disabled={removing !== null}
            onClick={() => setAsking(c)}
            className="inline-flex h-8 w-8 items-center justify-center text-cp-muted hover:text-cp-loss disabled:opacity-50"
          >
            ×
          </button>
        </span>
      ))}
      {asking ? (
        <p role="alert" className="m-0 flex w-full flex-wrap items-center gap-x-4 text-[13px] text-cp-text">
          Remove {asking.label}? Its purchases go back to automatic categories, and this can&apos;t be undone.
          <button
            type="button"
            autoFocus
            onClick={() => {
              setRemoving(asking.key);
              setAsking(null);
              void onRemove(asking).finally(() => setRemoving(null));
            }}
            className="min-h-10 font-medium text-cp-loss hover:underline"
          >
            Remove it
          </button>
          <button type="button" onClick={() => setAsking(null)} className="min-h-10 font-medium text-cp-accent hover:underline">
            Keep it
          </button>
        </p>
      ) : null}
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
const TAB_NAMES: Record<SpendingTab, string> = { overview: 'Overview', transactions: 'Transactions', recurring: 'Recurring' };
const LATEST = 5;
/** Marks an address the page wrote itself. */
const OWN = { own: true };
const ANY_TRANSACTION = { pageSize: 1 };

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
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [linked] = useState(() => fromAddress(params));
  const [selection, setSelection] = useState<PeriodSelection>(linked.selection);
  const [excluded, setExcluded] = useExcludedAccounts();
  const period = useSpendingPeriod(selection, excluded);
  const recurring = useRecurring(excluded);
  const [filters, setFilters] = useState<TransactionFilters>(linked.filters);
  /** The transaction whose details are open. */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openSeriesId, setOpenSeriesId] = useState<string | null>(null);
  const [pickedTab, setTab] = useState<SpendingTab>(linked.tab);
  const tab: SpendingTab = pickedTab === 'recurring' && recurring.missing ? 'overview' : pickedTab;
  // What is on screen stays in the address, so a reload or a saved link shows the same.
  const settledQ = useSettled(filters.q);
  const address = toAddress({ tab: pickedTab, selection, filters: { ...filters, q: settledQ } }, params).toString();
  useEffect(() => {
    if (address !== toAddress(fromAddress(params), params).toString()) setParams(new URLSearchParams(address), { replace: true, state: OWN });
  }, [address, params, setParams]);
  // A link to this page, followed while it is open.
  const [visit, setVisit] = useState(location.key);
  if (visit !== location.key) {
    setVisit(location.key);
    if ((location.state as { own?: boolean } | null)?.own !== true) {
      const asked = fromAddress(params);
      setSelection(asked.selection);
      setFilters(asked.filters);
      setTab(asked.tab);
      setSelectedId(null);
    }
  }
  // Month-by-month totals: an open category shows them, and the insights are worded from them.
  const monthly = useSpendingMonthly(excluded);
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
  /** null: not loaded, or an older backend. */
  const [attention, setAttention] = useState<Attention | null>(null);
  /** Goes up when something was saved: the transaction list asks again. */
  const [version, setVersion] = useState(0);
  const loadReview = (signal?: AbortSignal) => {
    const keep = <T,>(ask: Promise<T>, set: (value: T) => void) =>
      ask
        .then((value) => {
          if (!signal?.aborted) set(value);
        })
        .catch(() => undefined);
    return Promise.all([
      keep(spendingService.listLeftOut(signal), setLeftOut),
      keep(spendingService.listMatches(signal), setMatches),
      keep(spendingTransactionsService.getAttention(excluded, signal), setAttention),
    ]);
  };
  useEffect(() => {
    const ctrl = new AbortController();
    void loadReview(ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadReview: a new function each render, over `excluded` alone
  }, [excluded]);

  /** Reload everything on the page. */
  const refetch = async () => {
    setVersion((n) => n + 1);
    await Promise.all([refetchSummary(), period.refetch(), recurring.refetch(), loadReview()]);
    await monthly.refetch();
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

  /** Added a moment ago: usable at once, before the summary is read again. */
  const [added, setAdded] = useState<CustomCategory[]>([]);
  const customCategories = useMemo(() => {
    const known = summary?.customCategories ?? [];
    return [...known, ...added.filter((c) => !known.some((k) => k.key === c.key))];
  }, [summary, added]);
  /** What the last change did. `undo` is null once it can't be taken back. */
  const [changed, setChanged] = useState<{ text: string; category?: string; undo: unknown; failed?: boolean } | null>(null);
  const [undoing, setUndoing] = useState(false);

  /**
   * Saves one change to transactions. The rows on screen show it at once, the
   * figures follow quietly, and nothing else on the page moves. A failure puts
   * the rows back and rejects.
   */
  const change = async <T,>(show: (tx: SpendingTransactionItem) => SpendingTransactionItem, save: () => Promise<T>): Promise<T> => {
    const putBack = transactions.patch(show);
    setChanged(null);
    try {
      const result = await save();
      void refetch();
      return result;
    } catch (error) {
      putBack();
      throw error;
    }
  };

  const noteChange = (result: BulkResult, { category, treatAs }: Pick<BulkRequest, 'category' | 'treatAs'>) => {
    const count = result.changed + result.alsoChanged;
    setChanged({
      category,
      text:
        `${treatAs ? `${TREAT_AS_WORDS[treatAs]}: ` : ''}${count.toLocaleString()} ${count === 1 ? 'transaction' : 'transactions'} changed.` +
        (result.skipped > 0
          ? ` ${result.skipped.toLocaleString()} left as ${result.skipped === 1 ? 'it was' : 'they were'} (${category ? 'not spending, or ' : ''}matched).`
          : ''),
      undo: count > 0 ? result.undo : null,
    });
  };

  const handleNamePayment = async (payment: UnnamedPayment, category: string) => {
    setChanged(null);
    const result = await spendingTransactionsService.changeMany({ ids: [payment.transactionId], category, applyTo: 'all' });
    setAttention((now) => now && { ...now, repeating: now.repeating?.filter((p) => p.transactionId !== payment.transactionId) });
    noteChange(result, { category });
    void refetch();
  };

  const [currencyError, setCurrencyError] = useState(false);
  const handleCurrency = async (currency: string) => {
    setCurrencyError(false);
    try {
      await spendingPeriodService.setCurrency(currency);
      await refetch();
    } catch {
      setCurrencyError(true);
    }
  };

  const handleChangeMany = async (picked: readonly SpendingTransactionItem[], request: Omit<BulkRequest, 'ids'>) => {
    const ids = picked.map((tx) => tx.id);
    const { category, treatAs, applyTo } = request;
    const reached = changeCovers(picked, applyTo);
    const result = await change(
      (tx) => (reached(tx) ? withChange(tx, category, treatAs) : tx),
      () => spendingTransactionsService.changeMany({ ids, ...request }),
    );
    noteChange(result, request);
  };

  const handleUndo = async () => {
    if (!changed) return;
    setUndoing(true);
    try {
      await spendingTransactionsService.undoMany(changed.undo);
      setChanged({ text: 'Undone. Everything is as it was before.', undo: null });
      void refetch();
    } catch {
      setChanged({ undo: changed.undo, text: "Couldn't undo that. Try again.", failed: true });
    } finally {
      setUndoing(false);
    }
  };

  const handleCategoryChange = (tx: SpendingTransactionItem, category: CategoryKey, applyTo: 'one' | 'all') =>
    handleChangeMany([tx], { category, applyTo });

  const handleCount = async ({ transactionId, treatAs, applyTo }: CountsAsRequest) => {
    const tx = transactions.data?.transactions.find((t) => t.id === transactionId);
    const reached = changeCovers(tx ? [tx] : [], applyTo);
    const result = await change(
      (t) => (reached(t) ? withChange(t, undefined, treatAs) : t),
      async () => {
        const saved = await spendingTransactionsService.changeMany({ ids: [transactionId], treatAs, applyTo });
        if (saved.changed === 0) throw new Error('Nothing was changed');
        return saved;
      },
    );
    noteChange(result, { treatAs });
  };

  const handleSeparate = async (id: string, otherId: string) => {
    await spendingService.decideMatch({ a: { id }, b: { id: otherId } }, 'separate');
    await refetch();
  };

  const [peopleError, setPeopleError] = useState(false);
  const handleCountPeople = async (count: boolean) => {
    setPeopleError(false);
    try {
      await spendingService.setPayeeTreatment(ALL_PEOPLE, 'debit', count ? 'count' : 'leave_out');
      await refetch();
    } catch {
      setPeopleError(true);
    }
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
      const created = await spendingService.createCategory(label);
      setAdded((list) => [...list, created]);
      return created;
    } catch (error) {
      throw new Error(createCategoryError(error, label));
    }
  };

  const handleRemoveCategory = async (category: CustomCategory) => {
    setCategoryMessage(null);
    try {
      const res = await spendingService.deleteCategory(category.key);
      setAdded((list) => list.filter((c) => c.key !== category.key));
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
        className="max-sm:min-h-10"
        loading={syncing}
        icon={<AppIcon name="sync" size={16} />}
        onClick={() => void handleSync()}
      >
        <span className="max-sm:sr-only">Sync now</span>
      </Button>
      <Link
        to="/connections"
        className="inline-flex items-center gap-2 rounded-cp border border-cp-border px-3 py-1.5 max-sm:min-h-10 text-sm font-medium text-cp-text transition-colors hover:bg-cp-canvas"
      >
        <AppIcon name="brokers" size={16} />
        <span className="max-sm:sr-only">Manage accounts</span>
      </Link>
    </>
  );

  // The summary only knows linked accounts and the last weeks: older statements count as data too.
  const unsure = summary !== null && !hasSpendingData(summary);
  const anything = useTransactions(unsure ? ANY_TRANSACTION : null, version);
  const hasData = summary !== null && (!unsure || (anything.data?.total ?? 0) > 0);

  const view = useMemo(() => {
    if (!summary) return null;
    if (period.data) return viewFromPeriod(period.data);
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
    const custom = [...customCategories, ...(viewCustom ?? []), ...(recurringCustom ?? [])];
    return {
      slot: (key) => scale.slot(key),
      label: (key) => displayCategoryLabel(key, custom),
      icon: categoryIcon,
    };
  }, [categoryOrder, customCategories, viewCustom, recurringCustom]);

  // What Ask AI is told this page shows: names only, the assistant looks the numbers up itself.
  useAskAiItems([
    { label: 'Section', value: TAB_NAMES[tab] },
    { label: 'Period', value: selectionTitle(selection) },
    filters.category !== null && { label: 'Category', value: visuals.label(filters.category) ?? filters.category },
  ]);

  /** Open the list with these filters and nothing left over from before. */
  const openTransactions = (change: Partial<TransactionFilters>, transactionId: string | null = null) => {
    setTab('transactions');
    setFilters(applyFilters(NO_FILTERS, change));
    setSelectedId(transactionId);
    scrollToElement('spending-transactions');
  };

  const changeFilters = (change: Partial<TransactionFilters>) => {
    setFilters((current) => applyFilters(current, change));
    setSelectedId(null);
  };

  const flagActions: FlagActions = {
    showSeries: (seriesId) => {
      setTab('recurring');
      setOpenSeriesId(seriesId);
      scrollToElement(`series-${seriesId}`);
    },
    // Insights look back further than the month on screen, so these cover every date.
    showTransactions: (ids, label) => openTransactions({ only: { ids, label }, allDates: true }),
    showMerchant: (key, label) => openTransactions({ merchant: { key, label }, allDates: true }),
    showCategory: (key, range) => {
      if (range && !period.missing) setSelection({ preset: 'custom', from: range.from, to: range.to });
      openTransactions({ category: key });
    },
  };

  const range = view?.period ?? null;
  const listQuery = toQuery({ ...filters, q: settledQ }, range, excluded);
  const transactions = useTransactions(tab === 'transactions' && view ? listQuery : null, version);
  const latest = useTransactions(
    tab === 'overview' && view ? { ...(range ? { from: range.from, to: range.to } : {}), exclude: excluded, pageSize: LATEST } : null,
    version,
  );

  const previousRange = view?.previous && view.previous.coverage !== 'none' ? view.previous : null;
  const review = useSpendingReview(tab === 'overview' ? range : null, previousRange, excluded, version);

  // Series marked "Not a subscription" (saved with the dismissed insights) leave the list, its totals and the insights.
  const shownRecurring = useMemo(
    () => (recurring.data ? withoutHiddenSeries(recurring.data, preferences.dismissed) : null),
    [recurring.data, preferences.dismissed],
  );
  /** Merchants whose charges repeat (rent, bills, subscriptions). */
  const regularKeys = useMemo(() => new Set((shownRecurring?.data.recurring ?? []).map((s) => s.merchantKey)), [shownRecurring]);
  const seriesById = new Map((shownRecurring?.data.recurring ?? []).map((s) => [s.id, s]));
  const ruleInsights = shownRecurring
    ? flagsToInsights(shownRecurring.data.flags, { actions: flagActions, seriesById, categoryLabel: visuals.label })
    : [];
  // Facts for the AI wording. They describe now, so they are only built while the page shows the current month;
  // on another range the last answer stays.
  // The wording is kept for the whole picture, so none is asked for while accounts are left out.
  const onThisMonth = excluded.length === 0 && selection.preset === 'this_month' && period.data?.preset === 'this_month';
  const recurringFacts = shownRecurring?.data ?? null;
  const thisMonthFacts = onThisMonth ? period.data : null;
  const labelOf = visuals.label;
  const factPack = useMemo(
    () =>
      onThisMonth && recurringFacts
        ? buildSpendingFactPack({ recurring: recurringFacts, monthly: monthly.data, thisMonth: thisMonthFacts, categoryLabel: labelOf })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- labelOf: a new function each render over the same category names
    [onThisMonth, recurringFacts, monthly.data, thisMonthFacts],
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

  // The period's categories, and every other one the account has used in a year (the list can cover all dates).
  const filterCategories = [
    ...new Set([
      ...(view?.byCategory ?? []).map((c) => c.category),
      ...(monthly.data?.categories ?? []).map((c) => c.category),
      ...(transactions.data?.categories ?? []),
      ...(filters.category ? [filters.category] : []),
    ]),
  ];
  const recurringCount = shownRecurring?.data.recurring.length ?? 0;
  // Every account, the left-out ones too, comes with either list.
  const accounts = latest.data?.accounts ?? transactions.data?.accounts ?? [];
  const changeAccounts = (ids: readonly string[]) => {
    setExcluded(ids);
    setSelectedId(null);
    setFilters((current) => applyFilters(current, {}));
  };
  const suggested = matches?.suggested ?? [];
  const inMatch = new Set(suggested.flatMap((m) => [m.a.id, m.b?.id]));
  // A line that is also half of a suggested match is asked about once, as the match.
  const questions = (attention?.items ?? []).filter((item) => item.count > 1 || !inMatch.has(item.transactionId));
  const detailActions: TransactionActions = {
    onCount: handleCount,
    onCategory: handleCategoryChange,
    onCreateCategory: handleCreateCategory,
    onSeparate: handleSeparate,
    onNotTransaction: handleNotTransaction,
  };
  const tabOptions: { value: SpendingTab; label: string }[] = [
    { value: 'overview', label: 'Overview' },
    { value: 'transactions', label: 'Transactions' },
    // Without the recurring endpoint there is nothing to put on that tab.
    ...(recurring.missing
      ? []
      : [{ value: 'recurring' as const, label: recurringCount > 0 ? `Recurring · ${recurringCount}` : 'Recurring' }]),
  ];

  const changeNote = changed ? (
    <ChangeNote
      text={`${changed.category ? `${visuals.label(changed.category)}${/^\d/.test(changed.text) ? ': ' : ', '}` : ''}${changed.text}`}
      failed={changed.failed}
      canUndo={changed.undo !== null}
      busy={undoing}
      onUndo={() => void handleUndo()}
      onClose={() => setChanged(null)}
    />
  ) : null;
  const listed = transactions.data ?? latest.data;
  const currencies = listed?.currencies ?? [];

  // These dates didn't load: the figures at hand are for other ones, and must not stand under the new name.
  const failed = period.error !== null && period.stale;
  const notConverted = view
    ? [
        ...view.otherCurrencies.map((o) => `${formatMoney(o.spend, o.currency)} ${formatCurrencyCode(o.currency)}`),
        ...(view.moneyIn?.otherCurrencies ?? []).map((o) => `${formatMoney(o.total, o.currency)} ${formatCurrencyCode(o.currency)} earned`),
      ]
    : [];

  return (
    <PageShell
      title="Spending"
      description="Across your cards and bank accounts. Transfers between your own accounts and card payments aren't counted."
      actions={actions}
      compact
    >
      <div className="space-y-4">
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

        {(loading && !summary) || (unsure && anything.loading) || (hasData && !view) ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner />
          </div>
        ) : null}

        {unsure && !hasData && !anything.loading ? (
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

        {summary && hasData && view ? (
          <>
            <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="spending-toolbar">
              <Segmented<SpendingTab> ariaLabel="Spending sections" value={tab} onChange={setTab} options={tabOptions} className="bg-cp-card max-sm:w-full max-sm:[&>button]:flex-1" />
              <div className="flex min-w-0 items-center gap-2 max-sm:w-full max-sm:justify-between sm:ml-auto">
                <AccountFilter accounts={accounts} excluded={excluded} onChange={changeAccounts} institutionLogo={institutionLogo} />
                {!period.missing && tab !== 'recurring' ? (
                  <PeriodPicker
                    selection={selection}
                    onChange={(next) => {
                      setSelection(next);
                      changeFilters({ allDates: false, widened: false });
                    }}
                    period={view.period}
                    previous={view.previous}
                    loading={period.loading}
                    allDates={
                      tab === 'transactions' ? { on: filters.allDates, onPick: () => changeFilters({ allDates: true, widened: false }) } : undefined
                    }
                  />
                ) : null}
              </div>
            </div>
            <AccountsLeftOut accounts={accounts} excluded={excluded} onIncludeAll={() => changeAccounts([])} />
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

            {tab === 'overview' && !failed ? (
              <>
                <OverviewFigures
                  view={view}
                  review={review.data}
                  reviewLoading={review.loading}
                  someHidden={excluded.length > 0}
                  onOpen={(type) => openTransactions({ type })}
                />
                <NeedsAnswer
                  items={questions}
                  repeating={attention?.repeating}
                  customCategories={customCategories}
                  onName={handleNamePayment}
                  onCreateCategory={handleCreateCategory}
                  onSeeAll={() => openTransactions({ type: 'unsure', allDates: true })}
                  moreItems={Math.max(0, (attention?.total ?? 0) - (attention?.items.length ?? 0))}
                  matches={suggested}
                  brokenSources={sourcesNeedingAttention(summary.sources)}
                  missingStatements={lateStatements(review.data?.missingStatements ?? [])}
                  onCount={handleCount}
                  onMatch={handleDecideMatch}
                  onOpen={(id) => openTransactions({ only: { ids: [id], label: 'Needs your answer' }, allDates: true }, id)}
                />
                <SpendingTrend
                  key={`${view.daily[0]?.date ?? ''}:${view.daily.length}`}
                  view={view}
                  review={review.data}
                  regularKeys={regularKeys}
                  categoryLabel={visuals.label}
                />
                <div className="grid min-w-0 gap-5 lg:grid-cols-2 lg:items-start">
                  <TopSpending
                    view={view}
                    review={review.data}
                    regularKeys={regularKeys}
                    visuals={visuals}
                    onCategory={(category) => openTransactions({ category })}
                    onMerchant={(key, label) => openTransactions({ merchant: { key, label } })}
                    onPurchase={(id, label) => openTransactions({ only: { ids: [id], label } }, id)}
                  />
                  <div className="flex min-w-0 flex-col gap-5">
                    {review.data ? (
                      <IncomeSources review={review.data} onOpen={(key, label) => openTransactions({ type: 'income', merchant: { key, label } })} />
                    ) : null}
                    {review.data?.investments ? (
                      <InvestmentsCard data={review.data.investments} from={review.data.from} someHidden={excluded.length > 0} />
                    ) : null}
                    {shownRecurring ? (
                      <ComingUp visuals={visuals} upcoming={shownRecurring.data.upcoming} currency={view.currency} onSeeRecurring={() => setTab('recurring')} />
                    ) : null}
                  </div>
                </div>
                {latest.data && latest.data.total > 0 ? (
                  <SectionCard
                    title="Latest transactions"
                    testId="latest"
                    actions={
                      <button type="button" onClick={() => openTransactions({})} className="min-h-10 text-[13px] font-medium text-cp-accent hover:underline">
                        See all {latest.data.total.toLocaleString()}
                      </button>
                    }
                  >
                    {latest.data.transactions.map((tx) => (
                      <TransactionRow key={tx.id} tx={tx} visuals={visuals} day={formatShortDate(tx.date)} onOpen={() => openTransactions({}, tx.id)} />
                    ))}
                  </SectionCard>
                ) : null}
                {insights.length > 0 ? <WorthALook insights={insights} variant="rows" /> : null}
                {changeNote}
              </>
            ) : null}

            {tab === 'transactions' && !failed ? (
              <>
                <TransactionsPanel
                  state={transactions}
                  query={listQuery}
                  filters={filters}
                  onFilters={changeFilters}
                  categories={filterCategories}
                  visuals={visuals}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  customCategories={customCategories}
                  onChangeMany={handleChangeMany}
                  onCreateCategory={handleCreateCategory}
                  changed={changeNote}
                  details={(tx) => (
                    <TransactionDetails
                      key={tx.id}
                      tx={tx}
                        visuals={visuals}
                      customCategories={customCategories}
                      institutionLogo={institutionLogo}
                      actions={detailActions}
                      onClose={() => setSelectedId(null)}
                    />
                  )}
                  categoryDetail={
                    filters.category && !filters.allDates ? (
                      <CategoryDetail
                        key={filters.category}
                        category={filters.category}
                        visuals={visuals}
                        currency={view.currency}
                        total={view.byCategory.find((row) => row.category === filters.category)?.total ?? 0}
                        periodSpend={view.spend}
                        periodLabel={view.headlineLabel}
                        transactions={view.transactions}
                        merchants={view.insideCategory}
                        monthly={monthly.data}
                        merchantKey={filters.merchant?.key ?? null}
                        onMerchant={(key, label) => changeFilters({ merchant: key === null ? null : { key, label } })}
                        onClear={() => changeFilters({ category: null, merchant: null })}
                      />
                    ) : null
                  }
                />

                <SectionCard title="Rules, currency and matches" testId="spending-rules">
                  {leftOut ? (
                    <>
                      <label className="flex min-h-10 items-center gap-2 text-sm text-cp-text">
                        <input type="checkbox" checked={leftOut.countPeople} onChange={(e) => void handleCountPeople(e.target.checked)} />
                        Count payments to people as spending
                      </label>
                      {peopleError ? (
                        <p role="alert" className="m-0 text-sm text-cp-loss">
                          Couldn&apos;t save that. Try again.
                        </p>
                      ) : null}
                    </>
                  ) : null}
                  {currencies.length > 1 ? (
                    <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-cp-text">
                      <label htmlFor="totals-currency">Show totals in</label>
                      <Select id="totals-currency" value={listed?.currency} onChange={(e) => void handleCurrency(e.target.value)}>
                        {currencies.map((code) => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        ))}
                      </Select>
                      <span className="text-[13px] text-cp-muted">Other currencies are converted at each day&apos;s rate.</span>
                      {currencyError ? (
                        <p role="alert" className="m-0 w-full text-cp-loss">
                          Couldn&apos;t save that. Try again.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {matches && matches.matched.length > 0 ? <MatchesPanel matched={matches.matched} onDecide={handleDecideMatch} /> : null}
                  <button
                    type="button"
                    onClick={() => void handleRecategorize()}
                    disabled={recategorizing}
                    title="Re-check purchases you haven't categorized yourself against the latest rules"
                    className="inline-flex min-h-10 items-center text-sm font-medium text-cp-accent hover:underline disabled:opacity-50"
                  >
                    {recategorizing ? 'Re-running…' : 'Re-run auto categories'}
                  </button>
                  {categoryMessage ? (
                    <p className="m-0 mt-1 text-xs text-cp-muted" role="status">
                      {categoryMessage}
                    </p>
                  ) : null}
                  <CustomCategoryList categories={customCategories} onRemove={handleRemoveCategory} />
                </SectionCard>
              </>
            ) : null}

            {tab === 'recurring' ? (
              shownRecurring ? (
                <SavingsFinder
                  visuals={visuals}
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

            {notConverted.length > 0 && !failed ? (
              <p className="text-xs text-cp-muted" data-testid="other-currencies">
                Not included above: {notConverted.join(', ')}{' '}
                {view.mode === 'legacy' ? 'this month' : 'in this period'}, because there is no exchange rate for those days.
              </p>
            ) : null}

            {summary.sources.length > 0 || summary.lastTransactionAt ? (
              <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-xs text-cp-muted" aria-label="Data sources">
                {summary.sources.map((s) => (
                  <li key={`${s.source}-${s.institution}`} className="flex items-center gap-1.5">
                    <span aria-hidden className={`inline-block h-1.5 w-1.5 rounded-full ${s.status === 'ok' ? 'bg-cp-gain' : 'bg-cp-loss'}`} />
                    <Logo src={institutionLogo(s.institution)} name={s.institution} size="xs" />
                    {sourceLine(s, now)}
                  </li>
                ))}
                {summary.lastTransactionAt ? (
                  <li data-testid="last-purchase">Last purchase {formatDayAgo(summary.lastTransactionAt, localToday())}</li>
                ) : null}
              </ul>
            ) : null}
          </>
        ) : null}
      </div>
    </PageShell>
  );
}
