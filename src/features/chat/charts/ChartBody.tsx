import { BarChart, BarList, DonutChart, TimeSeriesChart } from '@/design/charts';
import { createDataColorScale, dataColorVar, type DataSlot } from '@/design/dataColors';
import { SectorIcon } from '@/design/EntityIcon';
import { AppIcon } from '@/design/Icons';
import { getPalette } from '@/design/tokens';
import type { ChartPayload } from '@/features/chat/contract';
import {
  comparisonNote,
  footnotesForChart,
  formatChartValue,
  groupPieSlices,
  isAmountBarKind,
  isMonthSeries,
  isSeriesEmpty,
  monthLabels,
  resolveTimeSeriesValueFormat,
  toBenchmarkPoints,
  toLinePoints,
} from '@/features/chat/charts/chartFormat';
import { useSystemTheme } from '@/hooks/useSystemTheme';

export type ChartBodyProps = {
  chart: ChartPayload;
  currency: string;
};

function UnknownTypeFallback({
  chart,
}: {
  chart: ChartPayload;
}) {
  return (
    <div className="rounded-cp border border-cp-border bg-cp-canvas px-3 py-4 text-sm text-cp-muted">
      <p className="text-cp-text font-medium">{chart.title}</p>
      <p className="mt-1">This chart type isn&apos;t supported yet.</p>
      {chart.asOf ? (
        <p className="mt-2 text-xs">As of {chart.asOf}</p>
      ) : null}
      {footnotesForChart(chart).map((note) => (
        <p key={note} className="mt-1 text-xs">
          {note}
        </p>
      ))}
    </div>
  );
}

export function ChartBody({ chart, currency }: ChartBodyProps) {
  const [theme] = useSystemTheme();
  const palette = getPalette(theme);
  const empty = isSeriesEmpty(chart, currency);
  const footnotes = footnotesForChart(chart);

  if (chart.type !== 'line' && chart.type !== 'pie' && chart.type !== 'bar') {
    return <UnknownTypeFallback chart={chart} />;
  }

  if (empty) {
    return (
      <div className="rounded-cp border border-cp-border bg-cp-canvas px-3 py-6 text-center text-sm text-cp-muted">
        <p>No data for this range</p>
        {footnotes.map((note) => (
          <p key={note} className="mt-2 text-xs">
            {note}
          </p>
        ))}
      </div>
    );
  }

  const points = chart.series[currency] ?? [];
  const formatOpts = {
    currency,
    valueFormat: chart.valueFormat,
    kind: chart.kind,
  };

  if (chart.type === 'line') {
    const linePoints = toLinePoints(points);
    // D8: net_worth_vs_benchmark → two percent lines; benchmark only where b is present.
    const benchmarkPoints =
      chart.kind === 'net_worth_vs_benchmark'
        ? toBenchmarkPoints(points)
        : [];
    const valueFormat = resolveTimeSeriesValueFormat(chart);
    const positive =
      linePoints.length < 2
        ? true
        : linePoints[linePoints.length - 1]!.value >= linePoints[0]!.value;

    return (
      <TimeSeriesChart
        data={linePoints}
        height={220}
        currency={currency}
        positive={positive}
        valueFormat={valueFormat}
        indianAxis={currency === 'INR' && valueFormat === 'currency'}
        pointMarkers={linePoints.length === 1}
        secondaryData={
          benchmarkPoints.length > 0 ? benchmarkPoints : undefined
        }
        className="min-w-0 max-w-full w-full"
      />
    );
  }

  if (chart.type === 'pie') {
    // Data colours in the order the chart lists its slices; the folded "Other" slice stays neutral grey.
    const grouped = groupPieSlices(points);
    const scale = createDataColorScale(grouped.map((slice) => slice.name).filter((name) => name !== 'Other'));
    const slices = grouped.map((slice) => {
      const slot: DataSlot = slice.name === 'Other' ? 'other' : scale.slot(slice.name);
      return { ...slice, slot, color: dataColorVar(slot) };
    });
    const total = slices.reduce((sum, slice) => sum + slice.value, 0);
    return (
      // The legend goes beside the donut only where the card has room for its names
      // and amounts; otherwise it wraps below. Card width decides, not the screen:
      // the Ask AI drawer is narrow on a wide screen.
      <div className="flex min-w-0 flex-wrap items-center justify-center gap-4">
        <DonutChart
          data={slices}
          valueKey="value"
          nameKey="name"
          formatValue={(value) => formatChartValue(value, formatOpts)}
          size={160}
        />
        <ul className="min-w-0 flex-[1_1_260px] divide-y divide-cp-border">
          {slices.map((slice, index) => (
            <li key={`${slice.name}-${index}`} className="flex items-center gap-2 py-1.5 text-[13px]">
              <SectorIcon name={slice.name} slot={slice.slot} />
              <span className="min-w-0 flex-1 truncate text-cp-text">{slice.name}</span>
              <span className="shrink-0 tabular-nums text-cp-muted">{formatChartValue(slice.value, formatOpts)}</span>
              <span className="w-12 shrink-0 text-right font-medium tabular-nums text-cp-text">
                {total > 0 ? ((slice.value / total) * 100).toFixed(1) : '0.0'}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // bar, one per month (spending_trend): a timeline, so upright bars in date order.
  if (isMonthSeries(points)) {
    return (
      <BarChart
        ariaLabel={chart.title}
        data={points.map((point) => {
          const labels = monthLabels(point.x);
          return { key: point.x, label: labels.short, title: labels.long, value: point.y };
        })}
        formatValue={(value) => formatChartValue(value, formatOpts)}
        className="min-w-0 max-w-full w-full"
      />
    );
  }

  // bar — amounts (top holdings, spending by category or merchant) are
  // unsigned and neutral. Signed gain/loss styling is reserved for real
  // changes (e.g. deferred gain ranking). A spending bar may carry the earlier
  // period's amount, shown under its own.
  const valueBars = isAmountBarKind(chart.kind);
  const rows = points.map((point) => {
    if (valueBars) {
      return {
        label: point.x,
        value: point.y,
        color: dataColorVar(1),
        secondary: comparisonNote(point, formatOpts),
      };
    }
    const positive = point.y >= 0;
    return {
      label: point.x,
      value: point.y,
      color: positive ? palette.gain : palette.loss,
      secondary: positive ? 'up' : 'down',
    };
  });

  return (
    <BarList
      data={rows}
      formatValue={(value) => {
        if (valueBars) {
          return formatChartValue(value, formatOpts);
        }
        const sign = value > 0 ? '+' : value < 0 ? '−' : '';
        const abs = formatChartValue(Math.abs(value), formatOpts);
        return `${sign}${abs}`;
      }}
      formatSecondary={
        valueBars
          ? (row) => row.secondary ?? null
          : (row) => {
              const up = row.secondary === 'up';
              return (
                <span
                  className="inline-flex items-center gap-1"
                  style={{ color: up ? palette.gain : palette.loss }}
                >
                  <AppIcon
                    name={up ? 'arrowUp' : 'arrowDown'}
                    size={12}
                    color="currentColor"
                  />
                  <span aria-hidden="true">{up ? '+' : '−'}</span>
                </span>
              );
            }
      }
      emptyLabel="No data for this range"
    />
  );
}
