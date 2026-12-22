import { useState, type ReactNode } from 'react';
import { Segmented } from '@/design/Segmented';
import { DonutChart } from '@/design/charts/DonutChart';
import { dataColorVar, DATA_SLOT_COUNT, type DataSlot } from '@/design/dataColors';
import { percent, wholeMoney } from '@/features/portfolio/holdingsFormat';

export interface MixItem {
  key: string;
  label: string;
  /** Value in the display currency. */
  value: number;
  slot: DataSlot;
  icon?: ReactNode;
}

export type BreakdownDimension = 'sector' | 'account' | 'currency';

export interface BreakdownView {
  dimension: BreakdownDimension;
  label: string;
  /** Largest first. */
  items: readonly MixItem[];
  /** Key of the item the list is filtered to, if any. */
  selectedKey: string | null;
}

interface HoldingsBreakdownProps {
  /** The ways to split what is on screen that the data supports. */
  views: readonly BreakdownView[];
  currency: string;
  onSelect: (dimension: BreakdownDimension, item: MixItem, selected: boolean) => void;
  /** Rows listed before "+N more". */
  limit?: number;
}

export const BREAKDOWN_ROW_LIMIT = 6;

/**
 * "Breakdown": what is on screen split by sector, account or currency, as a
 * ring with the rows beside it. A row filters the list; the panel follows the
 * filters. Long splits list the largest rows and keep the rest behind "+N more".
 */
export function HoldingsBreakdown({ views, currency, onSelect, limit = BREAKDOWN_ROW_LIMIT }: HoldingsBreakdownProps) {
  const [picked, setPicked] = useState<BreakdownDimension | null>(null);
  const [expanded, setExpanded] = useState(false);
  const usable = views.filter((view) => view.items.some((item) => item.value > 0));
  const view = usable.find((candidate) => candidate.dimension === picked) ?? usable[0];
  if (!view) return null;

  const total = view.items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const share = (item: MixItem) => (total > 0 ? (Math.max(0, item.value) / total) * 100 : 0);
  // The ring has a colour per slot; what is past the slots is one neutral segment.
  const head = view.items.slice(0, DATA_SLOT_COUNT);
  const tail = view.items.slice(DATA_SLOT_COUNT).reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const hidden = Math.max(0, view.items.length - limit);
  // A selected row stays in sight although it is past the limit.
  const rows =
    expanded || hidden === 0
      ? view.items
      : [...view.items.slice(0, limit), ...view.items.slice(limit).filter((item) => item.key === view.selectedKey)];

  return (
    <section aria-label="Breakdown" className="flex min-w-0 flex-col gap-3 rounded-cp-md border border-cp-border bg-cp-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-[15px] font-medium text-cp-text">Breakdown</h2>
        {usable.length > 1 && (
          <Segmented
            ariaLabel="Break down by"
            size="sm"
            options={usable.map((candidate) => ({ value: candidate.dimension, label: candidate.label }))}
            value={view.dimension}
            onChange={(next) => {
              setPicked(next);
              setExpanded(false);
            }}
            className="[&>button]:min-h-10 md:[&>button]:min-h-8"
          />
        )}
      </div>
      <div className="flex justify-center" data-testid="breakdown-ring">
        <DonutChart
          data={[
            ...head.map((item) => ({ name: item.label, value: Math.max(0, item.value), color: dataColorVar(item.slot) })),
            ...(tail > 0 ? [{ name: 'Other', value: tail, color: dataColorVar('other') }] : []),
          ]}
          nameKey="name"
          valueKey="value"
          size={132}
          thickness={13}
          formatValue={(value) => wholeMoney(value, currency)}
        />
      </div>
      <ul className="m-0 list-none p-0">
        {rows.map((item) => {
          const selected = view.selectedKey === item.key;
          return (
            <li key={item.key}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(view.dimension, item, selected)}
                title={item.label}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-1.5 py-1 text-left text-[13px] hover:bg-cp-canvas ${
                  selected ? 'bg-cp-accent-soft' : 'bg-transparent'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2 text-cp-text">
                  {item.icon ?? (
                    <i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: dataColorVar(item.slot) }} />
                  )}
                  {/* The name over its value: a narrow panel has no room for three columns. */}
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate">{item.label}</span>
                    <span className="truncate text-xs tabular-nums text-cp-muted">{wholeMoney(item.value, currency)}</span>
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums text-cp-text">{percent(share(item), 0)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          className="inline-flex min-h-10 items-center self-start rounded-md bg-transparent px-1.5 text-[13px] font-medium text-cp-accent hover:underline md:min-h-8"
        >
          {expanded ? 'Show fewer' : `+${hidden} more`}
        </button>
      )}
      <p className="m-0 text-xs leading-5 text-cp-muted">Select a row to filter the list. This panel follows your filters.</p>
    </section>
  );
}
