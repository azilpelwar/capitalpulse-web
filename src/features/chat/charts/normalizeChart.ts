/**
 * Shared chart payload normaliser for stream `chart` events and GET /chart.
 * Malformed fields are coerced so ChartCard never crashes on missing series /
 * rangeOptions / non-finite y values.
 */
import type {
  ChartPayload,
  ChartRange,
  SeriesPoint,
} from '@/features/chat/contract';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function normalizePoint(value: unknown): SeriesPoint | null {
  const point = asRecord(value);
  if (!point) {
    return null;
  }
  if (typeof point.x !== 'string') {
    return null;
  }
  // Only finite numbers — null, strings, and non-finite values are dropped.
  if (typeof point.y !== 'number' || !Number.isFinite(point.y)) {
    return null;
  }
  const result: SeriesPoint = { x: point.x, y: point.y };
  if (typeof point.b === 'number' && Number.isFinite(point.b)) {
    result.b = point.b;
  }
  return result;
}

function normalizeSeries(value: unknown): Record<string, SeriesPoint[]> {
  const record = asRecord(value);
  if (!record) {
    return {};
  }
  const series: Record<string, SeriesPoint[]> = {};
  for (const [key, rawPoints] of Object.entries(record)) {
    if (!Array.isArray(rawPoints)) {
      series[key] = [];
      continue;
    }
    const points: SeriesPoint[] = [];
    for (const raw of rawPoints) {
      const point = normalizePoint(raw);
      if (point) {
        points.push(point);
      }
    }
    series[key] = points;
  }
  return series;
}

function normalizeRangeOptions(value: unknown): ChartRange[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const options: ChartRange[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0) {
      options.push(item);
    }
  }
  return options;
}

function normalizeParams(value: unknown): ChartPayload['params'] {
  const record = asRecord(value);
  if (!record) {
    return {};
  }
  const params: ChartPayload['params'] = {};
  if (typeof record.symbol === 'string' && record.symbol.length > 0) {
    params.symbol = record.symbol;
  }
  if (typeof record.groupBy === 'string' && record.groupBy.length > 0) {
    params.groupBy = record.groupBy;
  }
  for (const key of ['period', 'from', 'to', 'category', 'merchant'] as const) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) {
      params[key] = value;
    }
  }
  if (typeof record.months === 'number' && Number.isInteger(record.months) && record.months > 0) {
    params.months = record.months;
  }
  return params;
}

function normalizeFootnotes(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((note): note is string => typeof note === 'string');
}

export class ChartNormalizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChartNormalizeError';
  }
}

function emptyChart(): ChartPayload {
  return {
    chartId: 'unknown',
    kind: 'unknown',
    type: 'unknown',
    title: 'Chart',
    range: null,
    rangeOptions: [],
    params: {},
    defaultCurrency: 'CAD',
    series: {},
    valueFormat: 'currency',
    asOf: '',
    footnotes: [],
  };
}

/**
 * Coerce unknown / partial chart JSON into a safe ChartPayload.
 * Missing series → {}; non-array series values → []; non-finite y dropped;
 * rangeOptions / params / footnotes get empty defaults.
 *
 * Used on the stream `chart` path (chatState) and GET /chart.
 * Non-object input soft-coerces to an empty chart. A plain object missing a
 * non-empty `chartId` or `type` is rejected so GET /chart can keep the
 * previous chart (#22 follow-up / `{ chart: {} }`).
 */
export function normalizeChart(input: unknown): ChartPayload {
  const raw = asRecord(input);
  if (!raw) {
    return emptyChart();
  }

  const chartId =
    typeof raw.chartId === 'string' ? raw.chartId.trim() : '';
  const chartType =
    typeof raw.type === 'string' ? raw.type.trim() : '';
  if (!chartId || !chartType) {
    throw new ChartNormalizeError('Chart payload missing chartId or type');
  }

  const range =
    raw.range === null
      ? null
      : typeof raw.range === 'string'
        ? raw.range
        : null;

  // Empty / whitespace asOf → '' so UI never renders "As of ." (#22).
  const asOfRaw = typeof raw.asOf === 'string' ? raw.asOf.trim() : '';

  return {
    chartId,
    kind: typeof raw.kind === 'string' ? raw.kind : 'unknown',
    type: chartType,
    title: typeof raw.title === 'string' ? raw.title : 'Chart',
    range,
    rangeOptions: normalizeRangeOptions(raw.rangeOptions),
    params: normalizeParams(raw.params),
    defaultCurrency:
      typeof raw.defaultCurrency === 'string' ? raw.defaultCurrency : 'CAD',
    series: normalizeSeries(raw.series),
    valueFormat:
      typeof raw.valueFormat === 'string' ? raw.valueFormat : 'currency',
    asOf: asOfRaw,
    footnotes: normalizeFootnotes(raw.footnotes),
  };
}
