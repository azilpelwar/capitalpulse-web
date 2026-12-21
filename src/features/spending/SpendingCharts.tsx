import type {
  CustomCategory,
  SpendingCardTotal,
  SpendingCategoryTotal,
  SpendingDay,
} from '@/features/spending/contract';
import { categoryLabel, categoryShade, categoryShortLabel } from '@/features/spending/categories';
import { formatMoney, formatShortDate } from '@/features/spending/format';

interface CategoryBarsProps {
  items: SpendingCategoryTotal[];
  currency: string;
  /** Show at most this many rows. */
  limit?: number;
  /** Kiosk / compact: short labels, whole-dollar amounts. */
  variant?: 'default' | 'kiosk';
  className?: string;
  /** The user's own categories, for labels. */
  customCategories?: readonly CustomCategory[];
}

/** Horizontal bars, widths relative to the biggest category. Plain CSS. */
export function CategoryBars({
  items,
  currency,
  limit,
  variant = 'default',
  className = '',
  customCategories = [],
}: CategoryBarsProps) {
  const rows = typeof limit === 'number' ? items.slice(0, limit) : items;
  const max = rows.reduce((m, r) => Math.max(m, r.total), 0);
  const kiosk = variant === 'kiosk';

  if (rows.length === 0) {
    return <p className="text-sm text-cp-muted">No spending this month yet.</p>;
  }

  return (
    <ul className={`flex flex-col ${kiosk ? 'gap-[1.6vmin]' : 'gap-3'} ${className}`} aria-label="Spending by category">
      {rows.map((row, i) => {
        const pct = max > 0 ? Math.max(2, (Math.max(0, row.total) / max) * 100) : 0;
        const label = kiosk
          ? categoryShortLabel(row.category, customCategories)
          : categoryLabel(row.category, customCategories);
        return (
          <li key={row.category} data-testid={`category-row-${row.category}`}>
            <div className="flex items-baseline justify-between gap-3">
              <span className={kiosk ? 'font-medium' : 'text-sm text-cp-text'}>{label}</span>
              <span className={`tabular-nums ${kiosk ? 'font-medium' : 'text-sm font-medium text-cp-text'}`}>
                {formatMoney(row.total, currency, { whole: kiosk })}
              </span>
            </div>
            <div
              className={`mt-1 w-full rounded-full bg-cp-canvas overflow-hidden ${
                kiosk ? 'h-[1.4vmin] min-h-[8px]' : 'h-2 border border-cp-border'
              }`}
            >
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, background: categoryShade(i) }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

interface DailyBarChartProps {
  days: SpendingDay[];
  currency: string;
}

/** 30-day spend as an SVG bar chart; the newest (today) bar is emphasised. */
export function DailyBarChart({ days, currency }: DailyBarChartProps) {
  if (days.length === 0) {
    return <p className="text-sm text-cp-muted">No daily data yet.</p>;
  }
  const width = 300;
  const height = 100;
  const gap = 2;
  const max = days.reduce((m, d) => Math.max(m, d.total), 0);
  const barWidth = (width - gap * (days.length - 1)) / days.length;
  const first = days[0];
  const last = days[days.length - 1];

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-32 block"
        role="img"
        aria-label={`Daily spending for the last ${days.length} days, highest ${formatMoney(max, currency)}`}
      >
        <line x1={0} x2={width} y1={height - 0.5} y2={height - 0.5} stroke="var(--cp-border)" strokeWidth={1} />
        {days.map((d, i) => {
          const h = max > 0 ? (Math.max(0, d.total) / max) * (height - 4) : 0;
          const isLast = i === days.length - 1;
          return (
            <rect
              key={d.date}
              data-testid="daily-bar"
              x={i * (barWidth + gap)}
              y={height - h}
              width={barWidth}
              height={h}
              rx={1}
              fill={isLast ? 'var(--cp-text)' : 'color-mix(in srgb, var(--cp-text) 38%, transparent)'}
            >
              <title>{`${formatShortDate(d.date)}: ${formatMoney(d.total, currency)}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex justify-between text-xs text-cp-muted tabular-nums">
        <span>{first ? formatShortDate(first.date) : ''}</span>
        <span>Peak {formatMoney(max, currency, { whole: true })}</span>
        <span>{last ? formatShortDate(last.date) : ''}</span>
      </figcaption>
    </figure>
  );
}

interface CardBreakdownProps {
  cards: SpendingCardTotal[];
  currency: string;
}

export function CardBreakdown({ cards, currency }: CardBreakdownProps) {
  if (cards.length === 0) {
    return <p className="text-sm text-cp-muted">No spending this month yet.</p>;
  }
  return (
    <ul className="divide-y divide-cp-border" aria-label="Spending by card">
      {cards.map((card) => (
        <li key={card.cardId} className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <div className="text-sm text-cp-text truncate">
              {card.label}
              {card.last4 ? <span className="text-cp-muted"> ••{card.last4}</span> : null}
            </div>
            <div className="text-xs text-cp-muted">
              {card.institution} · {card.count} {card.count === 1 ? 'purchase' : 'purchases'}
            </div>
          </div>
          <div className="text-sm font-medium text-cp-text tabular-nums">
            {formatMoney(card.total, currency)}
          </div>
        </li>
      ))}
    </ul>
  );
}
