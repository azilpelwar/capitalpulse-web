import { useId } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '@/design/Icons';
import { getPalette } from '@/design/tokens';
import { Button } from '@/components/ui/Button';
import type { ChartPayload } from '@/features/chat/contract';
import { ChartBody } from '@/features/chat/charts/ChartBody';
import { ChartRenderBoundary } from '@/features/chat/charts/ChartRenderBoundary';
import {
  chartSummary,
  footnotesForChart,
  formatChartDelta,
  seriesKeys,
  toLinePoints,
} from '@/features/chat/charts/chartFormat';
import { useChartView } from '@/features/chat/charts/useChartView';
import { useSystemTheme } from '@/hooks/useSystemTheme';
import { formatCurrencyCode } from '@/utils/labels';

export type ChartCardProps = {
  chart: ChartPayload;
};

export function ChartCard({ chart: initialChart }: ChartCardProps) {
  const {
    chart,
    currency,
    status,
    error,
    needsSignIn,
    pendingRange,
    setCurrency,
    selectRange,
    retry,
  } = useChartView(initialChart);

  const [theme] = useSystemTheme();
  const palette = getPalette(theme);
  const titleId = useId();
  const summaryId = useId();

  const keys = seriesKeys(chart);
  const showCurrency = keys.length > 1;
  const showRange =
    chart.type === 'line' &&
    chart.range != null &&
    (chart.rangeOptions?.length ?? 0) > 0;
  const loading = status === 'loading';
  const footnotes = footnotesForChart(chart);
  // role=status announces when this text changes (successful range switch).
  const rangeAnnouncement =
    status === 'idle' && chart.range ? `Showing ${chart.range}` : '';

  const linePoints = toLinePoints(chart.series[currency] ?? []);
  const delta =
    chart.type === 'line' && linePoints.length >= 2
      ? formatChartDelta(linePoints[0]!.value, linePoints[linePoints.length - 1]!.value, {
          currency,
          valueFormat: chart.valueFormat,
          kind: chart.kind,
        })
      : null;

  return (
    <figure
      className="my-3 w-full min-w-0 max-w-full overflow-hidden rounded-cp border border-cp-border p-3 sm:p-4"
      aria-labelledby={titleId}
      aria-describedby={summaryId}
      aria-busy={loading}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <h3
          id={titleId}
          className="text-[15px] font-medium text-cp-text min-w-0"
        >
          {chart.title}
        </h3>
        {delta && delta.direction !== 'flat' ? (
          <span
            className="inline-flex items-center gap-1 text-[13px] tabular-nums shrink-0"
            style={{
              color: delta.direction === 'up' ? palette.gain : palette.loss,
            }}
          >
            <AppIcon
              name={delta.direction === 'up' ? 'arrowUp' : 'arrowDown'}
              size={14}
              color="currentColor"
            />
            <span>
              {delta.sign}
              {delta.abs}
              {delta.showPercentOfStart
                ? ` (${delta.sign}${delta.pct})`
                : null}
            </span>
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        {showCurrency ? (
          <label className="flex items-center gap-2 text-[13px] text-cp-muted">
            <span>Currency</span>
            <select
              aria-label="Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="min-h-11 bg-cp-canvas border border-cp-border rounded-cp px-2 py-1 text-cp-text text-[13px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
            >
              {keys.map((key) => (
                <option key={key} value={key}>
                  {formatCurrencyCode(key)}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {showRange ? (
          <div
            role="group"
            aria-label="Chart range"
            className="flex flex-wrap gap-1"
          >
            {chart.rangeOptions.map((range) => {
              const pressed = chart.range === range;
              const pending = loading && pendingRange === range;
              return (
                <button
                  key={range}
                  type="button"
                  aria-pressed={pressed}
                  disabled={loading}
                  onClick={() => {
                    void selectRange(range);
                  }}
                  className={`min-h-11 px-2.5 py-1 text-[12px] rounded-cp border motion-safe:transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 ${
                    pressed
                      ? 'bg-cp-accent-soft text-cp-accent border-transparent font-medium'
                      : 'bg-transparent text-cp-muted border-cp-border hover:text-cp-text'
                  } ${loading ? 'opacity-70' : ''}`}
                >
                  {pending ? (
                    <span className="inline-flex items-center gap-1">
                      <AppIcon
                        name="spinner"
                        size={12}
                        color="currentColor"
                        className="motion-safe:animate-spin"
                      />
                      {range}
                    </span>
                  ) : (
                    range
                  )}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="min-w-0 max-w-full">
        {/* Key by chart identity + range so a later good range recovers from a render error (#22). */}
        <ChartRenderBoundary
          key={`${chart.chartId}:${chart.range ?? ''}`}
          chart={chart}
        >
          <ChartBody chart={chart} currency={currency} />
        </ChartRenderBoundary>
      </div>

      {status === 'error' && error ? (
        <div
          role="alert"
          className="mt-2 flex flex-wrap items-center gap-2 text-sm text-cp-loss"
        >
          <span>{error}</span>
          {needsSignIn ? (
            <Link
              to="/login"
              className="text-sm text-cp-accent underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 rounded-sm min-h-11 inline-flex items-center"
            >
              Sign in
            </Link>
          ) : (
            <Button type="button" size="sm" variant="secondary" onClick={retry}>
              Retry
            </Button>
          )}
        </div>
      ) : null}

      <p id={summaryId} className="sr-only">
        {chartSummary(chart, currency)}
      </p>
      <p className="sr-only" role="status">
        {rangeAnnouncement}
      </p>

      <figcaption className="mt-2 space-y-1">
        {chart.asOf ? (
          <p className="text-[12px] text-cp-muted">As of {chart.asOf}</p>
        ) : null}
        {chart.kind === 'fx_rate' ? (
          <p className="text-[12px] text-cp-muted">
            {chart.params.symbol ? `Pair: ${chart.params.symbol}` : `Unit: ${currency}`}
          </p>
        ) : null}
        {footnotes.map((note) => (
          <p key={note} className="text-[12px] text-cp-muted">
            {note}
          </p>
        ))}
      </figcaption>
    </figure>
  );
}
