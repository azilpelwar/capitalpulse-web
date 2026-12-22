import { useRef, useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import OverviewSummary from '@/features/overview/components/OverviewSummary';
import NetWorthTrendChart, {
  NET_WORTH_CHART_HEIGHT,
} from '@/features/overview/components/NetWorthTrendChart';
import AllocationCard from '@/features/overview/components/AllocationCard';
import HoldingsMap from '@/features/overview/components/HoldingsMap';
import MoversCard from '@/features/overview/components/MoversCard';
import LargestHoldings from '@/features/overview/components/LargestHoldings';
import GainBreakdown from '@/features/overview/components/GainBreakdown';
import ExportButtons from '@/features/overview/components/ExportButtons';
import { CardNote, OverviewCard } from '@/features/overview/components/OverviewCard';
import {
  buildLots,
  buildPositions,
  buildSplits,
  gainByAccount,
  gainByCurrency,
  positionsFromAnalytics,
} from '@/features/overview/overviewModel';
import { buildPortfolioInsightFacts } from '@/features/overview/portfolioInsights';
import { describePortfolioInsight } from '@/features/overview/overviewInsights';
import { useOverviewHoldings, type OverviewHoldings } from '@/features/overview/useOverviewHoldings';
import { usePortfolioSparklines } from '@/hooks/usePortfolioSparklines';
import { InsightList } from '@/design/InsightList';
import { convertMixedCurrencyTotals } from '@/utils/currencyTotals';
import { toDateString } from '@/utils/date';
import { formatDay } from '@/features/overview/overviewFormat';
import { SkeletonCard } from '@/components/ui/LoadingSkeleton';
import { Alert } from '@/components/ui/Alert';
import CurrencySwitch from '@/components/ui/CurrencySwitch';
import { useCurrency } from '@/contexts/useCurrency';
import { Button } from '@/components/ui/Button';
import { PageShell } from '@/design/PageShell';
import { AppIcon } from '@/design/Icons';
import { ICON_BUTTON_CLASS } from '@/design/ActionMenu';
import { useInstitutionLogos } from '@/features/connections/useInstitutionLogos';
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
  'Your total net worth across every currency, with allocation, movers and your largest holdings';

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
  const { summary, allocation, performance } = data;
  // Institution logos come from the connections catalog, as on Holdings.
  const logoFor = useInstitutionLogos();

  const model = useMemo(() => {
    const totals = convertMixedCurrencyTotals({
      summary,
      allocation,
      performance,
      displayCurrency: currency,
      convertAmount,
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
      positions,
      lots,
      splits: buildSplits(allocation, complete ? positions : [], currency, convertAmount),
      gainCurrency: gainByCurrency(performance, currency, convertAmount),
      gainAccount: complete ? gainByAccount(holdings.holdings, currency, convertAmount) : [],
      // Insights need the whole portfolio; without it only the freshness rule can speak.
      facts: buildPortfolioInsightFacts({
        positions: complete ? positions : [],
        lots: lots ?? [],
        displayCurrency: currency,
        summary,
        today: toDateString(new Date()),
      }),
    };
  }, [summary, allocation, performance, holdings.status, holdings.holdings, currency, convertAmount]);

  // Sentences are written on every render (not memoised) so they follow "hide amounts".
  // A fund's name rather than its internal code, wherever a sentence names a holding.
  const titles = new Map(model.positions.map((position) => [position.symbol, position.title ?? position.symbol]));
  const insights = model.facts.map((fact) =>
    describePortfolioInsight(fact, currency, (symbol) => titles.get(symbol) ?? symbol),
  );
  const hasCash = (allocation?.cash?.accounts?.length ?? 0) > 0;
  const hasPositions = model.positions.length > 0;
  // One request for every 30-day line on the page; lines are left out when it cannot be had.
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
      />

      <InsightList insights={insights} max={3} ariaLabel="Portfolio insights" />

      <NetWorthTrendChart
        summary={summary}
        allocation={allocation}
        performance={performance}
        currency={currency}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AllocationCard splits={model.splits} currency={currency} includesCash={hasCash} />
        {model.complete ? (
          hasPositions && (
            <HoldingsMap positions={model.positions} currency={currency} holdingsCount={model.lots?.length} />
          )
        ) : (
          <OverviewCard title="Holdings map">
            {holdings.status === 'loading' ? (
              <div className="h-[360px] animate-pulse rounded-cp bg-cp-canvas lg:h-[400px]" data-testid="holdings-loading" />
            ) : (
              <CardNote>
                Could not load your holdings for the map.{' '}
                <button
                  type="button"
                  onClick={holdings.reload}
                  className="inline-flex min-h-10 items-center bg-transparent font-medium text-cp-accent hover:underline"
                >
                  Try again
                </button>
              </CardNote>
            )}
          </OverviewCard>
        )}
      </div>

      {hasPositions && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <MoversCard positions={model.positions} currency={currency} lineOf={lineOf} />
          <LargestHoldings
            positions={model.positions}
            currency={currency}
            lineOf={lineOf}
            holdingsCount={model.lots?.length ?? summary?.holdingsCount}
          />
        </div>
      )}

      <GainBreakdown
        byCurrency={model.gainCurrency}
        byAccount={model.gainAccount}
        currency={currency}
        logoFor={logoFor}
      />
    </div>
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
