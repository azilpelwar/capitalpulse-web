import type { ReactNode } from 'react';
import { maskAmount } from '@/design/amountVisibility';
import { AppIcon } from '@/design/Icons';
import { Logo } from '@/design/Logo';
import { SectorIcon } from '@/design/EntityIcon';
import type { DataColorScale } from '@/design/dataColors';
import { formatCurrency } from '@/utils/formatters';
import type { Holding } from '@/types/portfolio';
import {
  nextSort,
  type GroupBy,
  type HoldingRow,
  type HoldingsSort,
  type SortColumn,
} from '@/features/portfolio/holdingsModel';
import { SectorPicker } from '@/features/portfolio/SectorPicker';
import { percent, signedMoney, signedPercent, toneClass, wholeMoney } from '@/features/portfolio/holdingsFormat';

export interface RowContext {
  /** Display currency of the `...Base` amounts. */
  currency: string;
  groupBy: GroupBy;
  showToday: boolean;
  sectorScale: DataColorScale;
  onEdit: (holding: Holding) => void;
  onDelete: (symbol: string) => void;
  /** Saves the user's sector for a holding no sector list covers (null clears). */
  onSetSector?: (symbol: string, sector: string | null) => Promise<void>;
}

/** A sector the user can set: none from a list, or one they set before. */
function canSetSector(row: HoldingRow, ctx: RowContext): boolean {
  return Boolean(ctx.onSetSector) && (!row.sector || Boolean(row.holding.sectorChoice));
}

function SectorTag({ row, ctx }: { row: HoldingRow; ctx: RowContext }) {
  const scale = ctx.sectorScale;
  if (ctx.onSetSector && canSetSector(row, ctx)) {
    return <SectorPicker symbol={row.symbol} choice={row.holding.sectorChoice ?? null} onChange={ctx.onSetSector} />;
  }
  if (!row.sector) return null;
  return (
    <span className="inline-flex min-w-0 max-w-[11rem] shrink-0 items-center gap-1 rounded-md border border-cp-border px-1.5 py-px text-[11px] font-medium leading-4 text-cp-muted">
      <SectorIcon name={row.sector} slot={scale.slot(row.sector)} size="sm" className="!h-3.5 !w-3.5" />
      <span className="truncate">{row.sector}</span>
    </span>
  );
}

export function TodayChange({ value }: { value: number | null }) {
  if (value === null) return <span className="text-cp-muted">–</span>;
  return (
    <span className={`inline-flex items-center gap-0.5 tabular-nums ${toneClass(value)}`}>
      {value !== 0 && <AppIcon name={value > 0 ? 'arrowUp' : 'arrowDown'} size={12} color="currentColor" />}
      {percent(Math.abs(value))}
    </span>
  );
}

/** Share of all holdings as a small bar plus the number (never colour alone). */
function ShareBar({ row, scale }: { row: HoldingRow; scale: DataColorScale }) {
  const color = row.sector ? scale.color(row.sector) : 'var(--cp-data-other)';
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-cp-border" aria-hidden="true">
        <span
          className="block h-full rounded-full"
          style={{ width: `${Math.min(100, Math.max(0, row.share))}%`, background: color }}
        />
      </span>
      <span className="w-11 shrink-0 text-right tabular-nums">{percent(row.share)}</span>
    </span>
  );
}

function RowActions({ row, ctx, size }: { row: HoldingRow; ctx: RowContext; size: 'touch' | 'compact' }) {
  const box = size === 'touch' ? 'h-10 w-10' : 'h-8 w-8';
  return (
    <span className="inline-flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => ctx.onEdit(row.holding)}
        aria-label={`Edit ${row.symbol}`}
        title="Edit holding"
        className={`inline-flex ${box} items-center justify-center rounded-cp bg-transparent text-cp-muted transition-colors hover:bg-cp-canvas hover:text-cp-accent`}
      >
        <AppIcon name="edit" size={16} color="currentColor" />
      </button>
      <button
        type="button"
        onClick={() => ctx.onDelete(row.symbol)}
        aria-label={`Delete ${row.symbol}`}
        title="Delete holding"
        className={`inline-flex ${box} items-center justify-center rounded-cp bg-transparent text-cp-muted transition-colors hover:bg-cp-canvas hover:text-cp-loss`}
      >
        <AppIcon name="trash" size={16} color="currentColor" />
      </button>
    </span>
  );
}

/** Second line under the symbol: company, plus the account when rows are not grouped by it. */
function subtitle(row: HoldingRow, groupBy: GroupBy): string {
  const name = row.name !== row.symbol ? row.name : '';
  const account = groupBy === 'account' ? '' : row.account.label;
  return [name, account].filter(Boolean).join(' · ');
}

/* ------------------------------------------------------------------- table */

function SortHeader({
  column,
  sort,
  onSort,
  align = 'right',
  children,
}: {
  column: SortColumn;
  sort: HoldingsSort;
  onSort: (sort: HoldingsSort) => void;
  align?: 'left' | 'right';
  children: ReactNode;
}) {
  const active = sort.column === column;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`px-3 py-0 text-xs font-medium ${align === 'right' ? 'text-right' : 'text-left'}`}
    >
      <button
        type="button"
        onClick={() => onSort(nextSort(sort, column))}
        className={`inline-flex min-h-9 items-center gap-1 bg-transparent font-medium hover:text-cp-text ${
          active ? 'text-cp-text' : 'text-cp-muted'
        }`}
      >
        {children}
        <AppIcon
          name={active ? (sort.direction === 'asc' ? 'arrowUp' : 'arrowDown') : 'sort'}
          size={12}
          color="currentColor"
          className={active ? 'text-cp-accent' : 'opacity-60'}
        />
      </button>
    </th>
  );
}

interface TableProps {
  rows: readonly HoldingRow[];
  ctx: RowContext;
  sort: HoldingsSort;
  onSort: (sort: HoldingsSort) => void;
  caption: string;
}

/** Desktop table. Scrolls inside its own box if the column ever gets too narrow. */
export function HoldingsTableView({ rows, ctx, sort, onSort, caption }: TableProps) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[720px] table-fixed border-collapse text-sm">
        <colgroup>
          <col />
          <col className="w-[60px]" />
          <col className="w-[100px]" />
          {ctx.showToday && <col className="w-[68px]" />}
          <col className="w-[96px]" />
          <col className="w-[104px]" />
          <col className="w-[96px]" />
          <col className="w-[76px]" />
        </colgroup>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-cp-border bg-cp-canvas">
            <SortHeader column="symbol" sort={sort} onSort={onSort} align="left">
              Holding
            </SortHeader>
            <SortHeader column="shares" sort={sort} onSort={onSort}>
              Qty
            </SortHeader>
            <SortHeader column="price" sort={sort} onSort={onSort}>
              Price
            </SortHeader>
            {ctx.showToday && (
              <SortHeader column="today" sort={sort} onSort={onSort}>
                Today
              </SortHeader>
            )}
            <SortHeader column="value" sort={sort} onSort={onSort}>
              Value
            </SortHeader>
            <th scope="col" className="px-3 text-left text-xs font-medium text-cp-muted">
              Share of total
            </th>
            <SortHeader column="gain" sort={sort} onSort={onSort}>
              Gain
            </SortHeader>
            <th scope="col" className="px-2 text-right text-xs font-medium text-cp-muted">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const { holding } = row;
            const foreign = row.currency !== ctx.currency;
            return (
              <tr key={row.id} className="border-b border-cp-border last:border-b-0 hover:bg-cp-canvas">
                <th scope="row" className="overflow-hidden px-3 py-2.5 text-left font-normal">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Logo src={holding.logoUrl} name={row.name} />
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-baseline gap-1.5">
                        <span className="whitespace-nowrap font-medium text-cp-text">{row.symbol}</span>
                        {row.name !== row.symbol && (
                          <span className="truncate text-xs text-cp-muted" title={row.name}>
                            {row.name}
                          </span>
                        )}
                      </span>
                      {(row.sector || canSetSector(row, ctx) || ctx.groupBy !== 'account') && (
                        <span className="mt-0.5 flex min-w-0 items-center gap-1.5">
                          <SectorTag row={row} ctx={ctx} />
                          {ctx.groupBy !== 'account' && (
                            <span className="truncate text-xs text-cp-muted" title={row.account.label}>
                              {row.account.label}
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  </span>
                </th>
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-cp-text">
                  {maskAmount(holding.shares.toLocaleString())}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  <span className="block text-cp-text">
                    {holding.currentPrice != null ? formatCurrency(holding.currentPrice, row.currency) : '–'}
                  </span>
                  <span className="block text-xs text-cp-muted">
                    avg {formatCurrency(holding.averagePurchasePrice, row.currency)}
                  </span>
                </td>
                {ctx.showToday && (
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <TodayChange value={row.dayPercent} />
                  </td>
                )}
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  <span className="block font-medium text-cp-text">{wholeMoney(row.valueBase, ctx.currency)}</span>
                  {foreign && (
                    <span className="block text-xs text-cp-muted">{wholeMoney(row.value, row.currency)}</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-left text-[13px] text-cp-text">
                  <ShareBar row={row} scale={ctx.sectorScale} />
                </td>
                <td className={`whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${toneClass(row.gainBase)}`}>
                  <span className="block font-medium">{signedMoney(row.gainBase, ctx.currency)}</span>
                  <span className="block text-xs">{signedPercent(row.gainPercent)}</span>
                </td>
                <td className="whitespace-nowrap px-2 py-2.5 text-right">
                  <RowActions row={row} ctx={ctx} size="compact" />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------- stacked row / tile */

/**
 * One holding as a stacked block: the key numbers without a sideways-scrolling
 * grid. Used for every row on a phone and for the Tiles view.
 */
export function HoldingCard({ row, ctx, framed = false }: { row: HoldingRow; ctx: RowContext; framed?: boolean }) {
  const { holding } = row;
  const foreign = row.currency !== ctx.currency;
  const sub = subtitle(row, ctx.groupBy);
  return (
    <div
      data-holding={row.symbol}
      className={`flex min-w-0 flex-col gap-2 p-4 ${framed ? 'rounded-cp-md border border-cp-border bg-cp-card' : ''}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <Logo src={holding.logoUrl} name={row.name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="text-[15px] font-medium text-cp-text">{row.symbol}</span>
            <SectorTag row={row} ctx={ctx} />
          </div>
          {sub && <div className="truncate text-xs text-cp-muted">{sub}</div>}
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <div className="text-[15px] font-medium text-cp-text">{wholeMoney(row.valueBase, ctx.currency)}</div>
          <div className={`text-xs ${toneClass(row.gainBase)}`}>
            {signedMoney(row.gainBase, ctx.currency)} ({signedPercent(row.gainPercent)})
          </div>
        </div>
      </div>

      <dl className="m-0 grid grid-cols-3 gap-x-3 gap-y-1 text-xs">
        <div className="min-w-0">
          <dt className="text-cp-muted">Qty</dt>
          <dd className="m-0 truncate tabular-nums text-cp-text">{maskAmount(holding.shares.toLocaleString())}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-cp-muted">Price</dt>
          <dd className="m-0 truncate tabular-nums text-cp-text">
            {holding.currentPrice != null ? formatCurrency(holding.currentPrice, row.currency) : '–'}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-cp-muted">Avg cost</dt>
          <dd className="m-0 truncate tabular-nums text-cp-text">
            {formatCurrency(holding.averagePurchasePrice, row.currency)}
          </dd>
        </div>
        {ctx.showToday && (
          <div className="min-w-0">
            <dt className="text-cp-muted">Today</dt>
            <dd className="m-0">
              <TodayChange value={row.dayPercent} />
            </dd>
          </div>
        )}
        {foreign && (
          <div className="col-span-2 min-w-0">
            <dt className="text-cp-muted">Value in {row.currency}</dt>
            <dd className="m-0 truncate tabular-nums text-cp-text">{wholeMoney(row.value, row.currency)}</dd>
          </div>
        )}
      </dl>

      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1 text-xs text-cp-text">
          <div className="mb-0.5 text-cp-muted">Share of total</div>
          <ShareBar row={row} scale={ctx.sectorScale} />
        </div>
        <RowActions row={row} ctx={ctx} size="touch" />
      </div>
    </div>
  );
}
