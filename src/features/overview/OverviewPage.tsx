import { useRef, useState, useEffect, useMemo } from 'react';
import { useAskAiItems } from '@/features/chat/session/askAi';
import { useNavigate } from 'react-router-dom';
import OverviewSummary from '@/features/overview/components/OverviewSummary';
import NetWorthTrendChart, {
  NET_WORTH_CHART_HEIGHT,
} from '@/features/overview/components/NetWorthTrendChart';
import AllocationCard from '@/features/overview/components/AllocationCard';
import HoldingsCard from '@/features/overview/components/HoldingsCard';
import LargestHoldings from '@/features/overview/components/LargestHoldings';
import ExportButtons from '@/features/overview/components/ExportButtons';
import { CardNote, OverviewCard } from '@/features/overview/components/OverviewCard';
import AccuracyCard from '@/features/overview/components/AccuracyCard';
import {
  buildLots,
  buildPositions,
  buildSplits,
  positionsFromAnalytics,
} from '@/features/overview/overviewModel';
import { buildPortfolioInsightFacts } from '@/features/overview/portfolioInsights';
import { describePortfolioInsight } from '@/features/overview/overviewInsights';
import { useOverviewHoldings, type OverviewHoldings } from '@/features/overview/useOverviewHoldings';
import { usePortfolioSparklines } from '@/hooks/usePortfolioSparklines';
import { InsightList } from '@/design/InsightList';
import { buildPortfolioFactPack } from '@/features/insights/portfolioFacts';
import { mergeSmartInsights } from '@/features/insights/smartInsights';
import { securityKey } from '@/lib/portfolio/portfolioStats';
import { useSmartInsights } from '@/features/insights/useSmartInsights';
import { convertMixedCurrencyTotals } from '@/utils/currencyTotals';
import { toDateString } from '@/utils/date';
import { formatDay } from '@/features/overview/overviewFormat';
import { SkeletonCard } from '@/components/ui/LoadingSkeleton';
import { Alert } from '@/components/ui/Alert';
import CurrencySwitch from '@/components/ui/CurrencySwitch';
import { useCurrency } from '@/contexts/useCurrency';
import { useCanConvert } from '@/hooks/useCanConvert';
import { Button } from '@/components/ui/Button';
import { PageShell } from '@/design/PageShell';
import { AppIcon } from '@/design/Icons';
import { ICON_BUTTON_CLASS } from '@/design/ActionMenu';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { GetStarted } from '@/components/onboarding/GetStarted';
import { getErrorMessage, isAbortError } from '@/lib/api/errors';
import { fetchAllAnalytics } from '@/services/analytics';
import type { AnalyticsBundle, AnalyticsSummary } from '@/types/analytics';
import type { CurrencyCode } from '@/types/currency';

type AnalyticsLoadSetters = {
  setAnalyticsData: (data: AnalyticsBundle | null) => void;
  setError: (message: string | null) => void;
  setIsLoading: (loading: boolean) => void;
  setShowEmpty: (empty: boolean) => void;
};

/**
 * Shared analytics load for mount and Refresh / Try again.
 * An aborted request leaves loading in place so a newer request can finish.
 */
async function loadOverviewAnalytics(
  setters: AnalyticsLoadSetters,
  signal?: AbortSignal,
): Promise<void> {
  try {
    const data = await fetchAllAnalytics(signal);
    if (signal?.aborted) return;
    if (data) {
      setters.setAnalyticsData(data);
      setters.setShowEmpty(false);
    } else {
      setters.setAnalyticsData(null);
      setters.setShowEmpty(true);
    }
  } catch (err: unknown) {
    if (isAbortError(err) || signal?.aborted) return;
    console.error('Failed to load analytics:', err);
    setters.setError(getErrorMessage(err, 'Failed to load analytics data'));
    setters.setShowEmpty(false);
  } finally {
    if (!signal?.aborted) {
      setters.setIsLoading(false);
    }
  }
}

const DEFAULT_DESCRIPTION =
  'Your net worth across every currency, where it sits and what moved';

/** From this width the header has room for Export and Refresh as two icon buttons. */
const ROOMY_HEADER = '(min-width: 480px)';

const OverviewPage = () => {
  const navigate = useNavigate();
  const [analyticsData, setAnalyticsData] = useState<AnalyticsBundle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Starts in the default currency (Settings); the header switch overrides it for this visit.
  const { defaultCurrency, ratesAsOf } = useCurrency();
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | null>(null);
  const overviewCurrency = currencyOverride ?? defaultCurrency;
  // What Ask AI is told this page shows.
  useAskAiItems([{ label: 'Shown in', value: overviewCurrency }]);
  const [showEmpty, setShowEmpty] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const holdings = useOverviewHoldings();

  const beginLoad = () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    return controller.signal;
  };

  const loadAnalytics = async () => {
    setIsLoading(true);
    setError(null);
    setShowEmpty(false);
    holdings.reload();
    await loadOverviewAnalytics(
      { setAnalyticsData, setError, setIsLoading, setShowEmpty },
      beginLoad(),
    );
  };

  // Mount path: isLoading already starts true. Avoid sync setState in the effect;
  // updates run after fetchAllAnalytics settles via the shared helper.
  useEffect(() => {
    const signal = beginLoad();
    void loadOverviewAnalytics(
      { setAnalyticsData, setError, setIsLoading, setShowEmpty },
      signal,
    );
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const isEmpty =
    showEmpty ||
    (analyticsData?.summary?.holdingsCount === 0 &&
      (analyticsData?.allocation?.cash?.accounts?.length ?? 0) === 0);
  const showDashboard = !isLoading && !isEmpty && analyticsData != null;
  const canExport = showDashboard && Boolean(analyticsData.allocation);
  const roomy = useMediaQuery(ROOMY_HEADER);
  const freshness = showDashboard ? buildFreshnessLine(analyticsData.summary, ratesAsOf ?? null) : null;

  return (
    <PageShell
      title="Overview"
      description={freshness ?? DEFAULT_DESCRIPTION}
      actions={
        // One row at every width: currency, the one primary action, then icon buttons.
        // On a phone, Export and Refresh share one "More actions" menu.
        <>
          <CurrencySwitch
            value={overviewCurrency}
            onChange={setCurrencyOverride}
            label="Overview display currency"
            compact
            className="[&_select]:min-h-10"
          />
          {showDashboard && (
            <Button
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={() => navigate('/portfolio')}
              icon={<AppIcon name="plus" size={16} color="currentColor" />}
            >
              Add holding
            </Button>
          )}
          {canExport && (
            <ExportButtons
              analyticsData={analyticsData}
              currency={overviewCurrency}
              extraItems={
                roomy
                  ? undefined
                  : [
                      {
                        id: 'refresh',
                        label: 'Refresh',
                        icon: <AppIcon name="sync" size={16} color="currentColor" />,
                        onSelect: () => void loadAnalytics(),
                        disabled: isLoading,
                      },
                    ]
              }
            />
          )}
          {(roomy || !canExport) && (
            <button
              type="button"
              aria-label="Refresh"
              title="Refresh: reload the latest holdings, prices and analytics"
              onClick={() => void loadAnalytics()}
              disabled={isLoading}
              className={ICON_BUTTON_CLASS}
            >
              <AppIcon name="sync" size={18} color="currentColor" className={isLoading ? 'animate-spin' : ''} />
            </button>
          )}
        </>
      }
    >
      {error && (
        <Alert
          variant="error"
          action={
            <button
              onClick={() => loadAnalytics()}
              className="mt-2 inline-flex min-h-10 items-center text-cp-accent hover:opacity-80 font-medium text-sm"
            >
              Try again
            </button>
          }
        >
          {error}
        </Alert>
      )}

      {isLoading ? (
        <div data-testid="overview-loading" className="flex flex-col gap-4 sm:gap-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SkeletonCard />
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </div>
          <div className="rounded-cp-md border border-cp-border bg-cp-card p-4 sm:p-5">
            <div className="mb-4 h-6 w-40 animate-pulse rounded bg-cp-canvas" />
            <div
              className="animate-pulse rounded-cp bg-cp-canvas"
              style={{ height: NET_WORTH_CHART_HEIGHT }}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="h-64 animate-pulse rounded-cp-md border border-cp-border bg-cp-card" />
            <div className="h-64 animate-pulse rounded-cp-md border border-cp-border bg-cp-card" />
          </div>
        </div>
      ) : isEmpty ? (
        <GetStarted />
      ) : analyticsData ? (
        <OverviewDashboard data={analyticsData} holdings={holdings} currency={overviewCurrency} />
      ) : null}
    </PageShell>
  );
};

interface OverviewDashboardProps {
  data: AnalyticsBundle;
  holdings: OverviewHoldings;
  currency: CurrencyCode;
}

/** Everything under the header once analytics have loaded. */
function OverviewDashboard({ data, holdings, currency }: OverviewDashboardProps) {
  const { convertAmount } = useCurrency();
  const canConvert = useCanConvert();
  const { summary, allocation, performance } = data;

  const model = useMemo(() => {
    const totals = convertMixedCurrencyTotals({
      summary,
      allocation,
      performance,
      displayCurrency: currency,
      convertAmount,
      canConvert,
    });
    const complete = holdings.status === 'ready';
    const positions = complete
      ? buildPositions(holdings.holdings, currency, convertAmount)
      : holdings.status === 'error'
        ? positionsFromAnalytics(allocation, performance, totals.totalValue, currency, convertAmount)
        : [];
    const lots = complete ? buildLots(holdings.holdings, currency, convertAmount) : null;
    return {
      complete,
      unconverted: totals.unconverted ?? [],
      positions,
      lots,
      splits: buildSplits(allocation, complete ? positions : [], currency, convertAmount, complete ? holdings.holdings : []),
      // Insights need the whole portfolio; without it only the freshness rule can speak.
      facts: buildPortfolioInsightFacts({
        positions: complete ? positions : [],
        lots: lots ?? [],
        displayCurrency: currency,
        summary,
        today: toDateString(new Date()),
      }),
    };
  }, [summary, allocation, performance, holdings.status, holdings.holdings, currency, convertAmount, canConvert]);

  // Sentences are written on every render (not memoised) so they follow "hide amounts".
  // A fund's name rather than its internal code, wherever a sentence names a holding.
  const titles = new Map(model.positions.map((position) => [position.symbol, position.title ?? position.symbol]));
  const ruleInsights = model.facts.map((fact) =>
    describePortfolioInsight(fact, currency, (symbol) => titles.get(symbol) ?? symbol),
  );
  // The same facts, plus the largest holdings and the splits, for the AI wording. Null until holdings are complete.
  const units = useMemo(() => {
    // Units per security over all accounts: what tells a buy or a sale from a price move.
    const map = new Map<string, number>();
    for (const holding of holdings.holdings) {
      if (typeof holding.shares !== 'number' || !Number.isFinite(holding.shares)) continue;
      const key = securityKey(holding.symbol, holding.currency || 'USD');
      map.set(key, (map.get(key) ?? 0) + holding.shares);
    }
    return map;
  }, [holdings.holdings]);
  const factPack = useMemo(
    () =>
      model.complete
        ? buildPortfolioFactPack({
            page: 'overview',
            currency,
            ruleFacts: model.facts,
            entries: model.positions.map((position) => ({
              key: position.id,
              title: position.title ?? position.symbol,
              name: position.name,
              currency: position.currency,
              value: position.value,
              share: position.share,
              gain: position.pnl,
              gainPercent: position.pnlPercent,
              dayChange: position.dayChange,
              dayPercent: position.dayChangePercent,
              sector: position.sector ?? null,
              accounts: position.accounts,
              units: units.get(position.id) ?? null,
            })),
          })
        : null,
    [model.complete, model.facts, model.positions, currency, units],
  );
  // AI-written insights first, then the rules they do not cover. Without an answer: the rules, as before.
  const insights = mergeSmartInsights(ruleInsights, useSmartInsights('overview', factPack), currency);
  const hasCash = (allocation?.cash?.accounts?.length ?? 0) > 0;
  const hasPositions = model.positions.length > 0;
  // One request for every price line on the page; lines are left out when it cannot be had.
  const sparklines = usePortfolioSparklines(model.complete && hasPositions);
  const lineOf = sparklines.available ? sparklines.of : undefined;

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <OverviewSummary
        summary={summary}
        allocation={allocation}
        performance={performance}
        positions={model.positions}
        lots={model.lots ?? undefined}
        currency={currency}
        chart={
          <NetWorthTrendChart
            embedded
            summary={summary}
            allocation={allocation}
            performance={performance}
            currency={currency}
          />
        }
      />

      <AccuracyCard accuracy={summary?.accuracy} unconverted={model.unconverted} currency={currency} />

      <InsightList insights={insights} max={3} variant="rows" title="Worth a look" ariaLabel="Portfolio insights" />

      <AllocationCard splits={model.splits} currency={currency} includesCash={hasCash} />

      {model.complete ? (
        hasPositions && (
          <HoldingsCard
            positions={model.positions}
            currency={currency}
            lineOf={lineOf}
            holdingsCount={model.lots?.length ?? summary?.holdingsCount}
          />
        )
      ) : (
        <OverviewCard title="Holdings">
          {holdings.status === 'loading' ? (
            <div className="h-[300px] animate-pulse rounded-cp bg-cp-canvas" data-testid="holdings-loading" />
          ) : hasPositions ? (
            // The holdings did not load: the largest ones still come from the analytics.
            <>
              <LargestHoldings embedded positions={model.positions} currency={currency} limit={6} />
              <RetryNote onRetry={holdings.reload}>Could not load every holding.</RetryNote>
            </>
          ) : (
            <RetryNote onRetry={holdings.reload}>Could not load your holdings.</RetryNote>
          )}
        </OverviewCard>
      )}
    </div>
  );
}

function RetryNote({ children, onRetry }: { children: string; onRetry: () => void }) {
  return (
    <CardNote>
      {children}{' '}
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-10 items-center bg-transparent font-medium text-cp-accent hover:underline"
      >
        Try again
      </button>
    </CardNote>
  );
}

function buildFreshnessLine(summary: AnalyticsSummary | undefined, ratesAsOf: string | null): string | null {
  if (!summary || summary.pricesAsOf == null) return null;

  const fxDate = ratesAsOf ?? summary.fxAsOf ?? null;
  const parts = [
    `Prices as of ${formatDay(summary.pricesAsOf)}`,
    `FX as of ${fxDate ? formatDay(fxDate) : '—'}`,
  ];

  const stale = summary.stalePriceCount ?? 0;
  if (stale > 0) {
    parts.push(
      stale === 1 ? '1 holding has outdated prices' : `${stale} holdings have outdated prices`,
    );
  }
  if (summary.lastSync?.status === 'failed') {
    parts.push('last price update failed');
  }

  return parts.join(' · ');
}

export default OverviewPage;
