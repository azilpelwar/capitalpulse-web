import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import SummaryStatsCards from '@/features/overview/components/SummaryStatsCards';
import NetWorthTrendChart, {
  NET_WORTH_CHART_HEIGHT,
} from '@/features/overview/components/NetWorthTrendChart';
import AllocationCharts from '@/features/overview/components/AllocationCharts';
import PerformanceCharts from '@/features/overview/components/PerformanceCharts';
import TopHoldingsChart from '@/features/overview/components/TopHoldingsChart';
import ExportButtons from '@/features/overview/components/ExportButtons';
import { SkeletonCard } from '@/components/ui/LoadingSkeleton';
import { Alert } from '@/components/ui/Alert';
import CurrencySwitch from '@/components/ui/CurrencySwitch';
import { useCurrency } from '@/contexts/useCurrency';
import { Button } from '@/components/ui/Button';
import { PageShell } from '@/design/PageShell';
import { AppIcon } from '@/design/Icons';
import { GetStarted } from '@/components/onboarding/GetStarted';
import { getErrorMessage, isAbortError } from '@/lib/api/errors';
import { fetchAllAnalytics } from '@/services/analytics';
import type { AnalyticsBundle } from '@/types/analytics';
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

const OverviewPage = () => {
  const navigate = useNavigate();
  const [analyticsData, setAnalyticsData] = useState<AnalyticsBundle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Starts in the default currency (Settings); the header switch overrides it for this visit.
  const { defaultCurrency } = useCurrency();
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | null>(null);
  const overviewCurrency = currencyOverride ?? defaultCurrency;
  const [showEmpty, setShowEmpty] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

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

  return (
    <PageShell
      title="Overview"
      description="Your total net worth across every currency, with allocation, performance and top holdings"
      actions={
        <>
          <CurrencySwitch
            value={overviewCurrency}
            onChange={setCurrencyOverride}
            label="Overview display currency"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => loadAnalytics()}
            disabled={isLoading}
            title="Reload latest holdings, prices, and analytics from the server"
            icon={<AppIcon name="sync" size={16} className={isLoading ? 'animate-spin' : ''} />}
          >
            Refresh
          </Button>
        </>
      }
    >
      {error && (
        <Alert
          variant="error"
          action={
            <button
              onClick={() => loadAnalytics()}
              className="mt-2 text-cp-accent hover:opacity-80 font-medium text-sm"
            >
              Try again
            </button>
          }
        >
          {error}
        </Alert>
      )}

      {isLoading ? (
        <div data-testid="overview-loading">
          <div className="mb-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </div>
          <div className="mb-8 rounded-cp-md border border-cp-border bg-cp-card p-6">
            <div className="mb-4 h-6 w-40 animate-pulse rounded bg-cp-canvas" />
            <div
              className="animate-pulse rounded-cp bg-cp-canvas"
              style={{ height: NET_WORTH_CHART_HEIGHT }}
            />
          </div>
          <div className="rounded-cp-md border border-cp-border bg-cp-card p-6">
            <div className="mb-6 h-6 w-52 animate-pulse rounded bg-cp-canvas" />
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
              <div className="h-40 animate-pulse rounded-cp bg-cp-canvas" />
              <div className="h-40 animate-pulse rounded-cp bg-cp-canvas" />
              <div className="h-40 animate-pulse rounded-cp bg-cp-canvas" />
            </div>
          </div>
        </div>
      ) : showEmpty ||
        (analyticsData?.summary?.holdingsCount === 0 &&
          (analyticsData?.allocation?.cash?.accounts?.length ?? 0) === 0) ? (
        <GetStarted />
      ) : analyticsData ? (
        <>
          <div className="mb-8">
            <SummaryStatsCards
              summary={analyticsData.summary}
              allocation={analyticsData.allocation}
              performance={analyticsData.performance}
              currency={overviewCurrency}
            />
          </div>

          <div className="mb-8">
            <NetWorthTrendChart
              summary={analyticsData.summary}
              allocation={analyticsData.allocation}
              performance={analyticsData.performance}
              currency={overviewCurrency}
            />
          </div>

          <div className="mb-8">
            <div className="flex gap-3 justify-between items-center flex-wrap">
              <h2 className="text-lg font-medium text-cp-text tracking-tight">Quick Actions</h2>
              <div className="flex gap-3 flex-wrap">
                <Button
                  size="sm"
                  onClick={() => navigate('/portfolio')}
                  icon={<AppIcon name="plus" size={16} color="currentColor" />}
                >
                  Add Holding
                </Button>
                {analyticsData.allocation && (
                  <ExportButtons analyticsData={analyticsData} currency={overviewCurrency} />
                )}
              </div>
            </div>
          </div>

          <div className="mb-8">
            <AllocationCharts allocation={analyticsData.allocation} currency={overviewCurrency} />
          </div>

          <div className="mb-8">
            <PerformanceCharts performance={analyticsData.performance} currency={overviewCurrency} />
          </div>

          {(analyticsData.allocation?.topHoldings?.length ?? 0) > 0 && (
            <div className="mb-8">
              <TopHoldingsChart
                holdings={analyticsData.allocation.topHoldings}
                allocation={analyticsData.allocation}
                currency={overviewCurrency}
              />
            </div>
          )}
        </>
      ) : null}
    </PageShell>
  );
};

export default OverviewPage;
