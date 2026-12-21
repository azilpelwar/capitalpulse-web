import { useId, useMemo, useState, type ReactNode } from 'react';
import { ALLOCATION_COLORS } from '@/design/charts/chartTheme';
import { donutSegment } from '@/design/charts/donutPath';

/**
 * Mercury-style donut: thin ring + center metric; legend lives beside, not on slices.
 */
interface DonutChartProps<T extends object> {
  data?: T[];
  valueKey: keyof T;
  nameKey: keyof T;
  colors?: string[];
  size?: number;
  thickness?: number;
  formatValue?: (value: number, row?: T | DonutSlice<T>) => string;
  emptyLabel?: string;
}

interface DonutSlice<T extends object> {
  name: unknown;
  value: number;
  color: string;
  raw: T;
  portion: number;
  start: number;
  end: number;
  percentage: number;
}

function optionalRowColor(row: object): string | undefined {
  if (!('color' in row)) return undefined;
  const color = (row as { color?: unknown }).color;
  return typeof color === 'string' ? color : undefined;
}

function asReactChild(value: unknown): ReactNode {
  if (value == null || typeof value === 'boolean') return null;
  if (typeof value === 'string' || typeof value === 'number') return value;
  return String(value);
}

export function DonutChart<T extends object>({
  data = [],
  valueKey = 'value' as keyof T,
  nameKey = 'name' as keyof T,
  colors = ALLOCATION_COLORS,
  size = 160,
  thickness = 18,
  formatValue,
  emptyLabel = 'No data',
}: DonutChartProps<T>) {
  const gradId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const { slices, total } = useMemo(() => {
    const rows = (data || [])
      .map((row, index) => ({
        name: row[nameKey],
        value: Number(row[valueKey]) || 0,
        color: optionalRowColor(row) || colors[index % colors.length]!,
        raw: row,
      }))
      .filter((row) => row.value > 0);

    const sum = rows.reduce((acc, row) => acc + row.value, 0);
    const built = rows.reduce<{ slices: DonutSlice<T>[]; angle: number }>(
      (acc, row) => {
        const portion = sum > 0 ? row.value / sum : 0;
        const start = acc.angle;
        const end = acc.angle + portion * Math.PI * 2;
        acc.slices.push({ ...row, portion, start, end, percentage: portion * 100 });
        return { slices: acc.slices, angle: end };
      },
      { slices: [], angle: -Math.PI / 2 },
    ).slices;
    return { slices: built, total: sum };
  }, [data, valueKey, nameKey, colors]);

  if (!slices.length) {
    return (
      <div
        className="flex items-center justify-center text-sm text-cp-muted"
        style={{ width: size, height: size }}
      >
        {emptyLabel}
      </div>
    );
  }

  const r = size / 2;
  const inner = r - thickness;
  const active = activeIndex != null ? slices[activeIndex] : null;
  const centerLabel = active
    ? active.name
    : 'Total';
  const centerValue = active
    ? (formatValue ? formatValue(active.value, active) : `${active.percentage.toFixed(1)}%`)
    : (formatValue ? formatValue(total) : `${total.toLocaleString()}`);

  return (
    <div className="relative inline-flex" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--cp-border)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--cp-border)" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <circle cx={r} cy={r} r={(r + inner) / 2} fill="none" stroke={`url(#${gradId})`} strokeWidth={thickness} />
        {slices.map((slice, index) => {
          const path = donutSegment(r, r, r - 1, inner, slice.start, slice.end);
          const isActive = activeIndex === index;
          return (
            <path
              key={`${String(slice.name)}-${index}`}
              d={path}
              fill={slice.color}
              opacity={activeIndex == null || isActive ? 1 : 0.45}
              className="transition-opacity duration-150 cursor-pointer"
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              onFocus={() => setActiveIndex(index)}
              onBlur={() => setActiveIndex(null)}
            />
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-cp-muted truncate max-w-full">
          {asReactChild(centerLabel)}
        </p>
        <p className="text-[15px] font-medium text-cp-text tabular-nums tracking-tight mt-0.5 truncate max-w-full">
          {centerValue}
        </p>
      </div>
    </div>
  );
}

interface AllocationLegendProps<T extends object> {
  data?: T[];
  valueKey: keyof T;
  nameKey: keyof T;
  colors?: string[];
  formatValue?: (value: number, row?: T) => string;
  formatPercent?: (pct: number, row: T) => string | null | false;
}

export function AllocationLegend<T extends object>({
  data = [],
  valueKey = 'value' as keyof T,
  nameKey = 'name' as keyof T,
  colors = ALLOCATION_COLORS,
  formatValue,
  formatPercent,
}: AllocationLegendProps<T>) {
  const total = data.reduce((sum, row) => sum + (Number(row[valueKey]) || 0), 0);

  return (
    <ul className="space-y-2 w-full">
      {data.map((row, index) => {
        const value = Number(row[valueKey]) || 0;
        const pct = total > 0 ? (value / total) * 100 : 0;
        const color = optionalRowColor(row) || colors[index % colors.length]!;
        return (
          <li
            key={`${String(row[nameKey])}-${index}`}
            className="flex items-center justify-between gap-3 py-2 border-b border-cp-border last:border-0"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{ backgroundColor: color }}
              />
              <span className="text-[14px] font-medium text-cp-text truncate">
                {asReactChild(row[nameKey])}
              </span>
            </div>
            <div className="text-right shrink-0 tabular-nums">
              <p className="text-[14px] font-medium text-cp-text">
                {formatValue ? formatValue(value, row) : value.toLocaleString()}
              </p>
              {(() => {
                const pctLabel = formatPercent
                  ? formatPercent(pct, row)
                  : `${pct.toFixed(1)}%`;
                if (pctLabel == null || pctLabel === false) return null;
                return <p className="text-[12px] text-cp-muted">{pctLabel}</p>;
              })()}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
