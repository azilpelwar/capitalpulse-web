import type { MouseEvent, ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { Logo } from '@/design/Logo';
import { SectorIcon } from '@/design/EntityIcon';
import type { DataColorScale } from '@/design/dataColors';
import type { Holding } from '@/types/portfolio';
import type { HoldingSparkline } from '@/hooks/usePortfolioSparklines';
import {
  nextSort,
  type GroupBy,
  type HoldingRow,
  type HoldingsSort,
  type SortColumn,
} from '@/features/portfolio/holdingsModel';
import { SectorPicker } from '@/features/portfolio/SectorPicker';
import { percent, toneClass } from '@/features/portfolio/holdingsFormat';
import { columnCss, LINE_WIDTH, type TableColumn, type TablePlan } from '@/features/portfolio/holdingsColumns';
import { PriceLine } from '@/features/portfolio/PriceLine';
import { COST_UNKNOWN, COST_UNKNOWN_HINT, rowTexts } from '@/features/portfolio/holdingsRowText';

export interface RowContext {
  /** Display currency of the `...Base` amounts. */
  currency: string;
  groupBy: GroupBy;
  showToday: boolean;
  /** The window of the price lines in words ("1 year"): their column heading. */
  linePeriod: string;
  /** False when the price lines cannot be had (older server): their column and cells are left out. */
  showLine: boolean;
  /** The price line of a holding, by its `priceKey`. */
  lineOf: (priceKey: string | null) => HoldingSparkline;
  sectorScale: DataColorScale;
  onEdit: (holding: Holding) => void;
  onDelete: (symbol: string) => void;
  /** Saves the user's sector for a holding no sector list covers (null clears). */
  onSetSector?: (symbol: string, sector: string | null) => Promise<void>;
  /** Opens the details of a holding. Missing: rows are not selectable. */
  onOpen?: (row: HoldingRow) => void;
  /** True for the rows of the holding whose details are open. */
  isOpen?: (row: HoldingRow) => boolean;
}

/** A click on a control inside a row (edit, delete, the sector picker) is that control's alone. */
const INTERACTIVE = 'button, a, input, select, textarea, label, [role="listbox"], [role="menu"], [role="dialog"]';
function rowClick(row: HoldingRow, ctx: RowContext) {
  if (!ctx.onOpen) return undefined;
  return (event: MouseEvent<HTMLElement>) => {
    if (event.defaultPrevented || (event.target as Element).closest?.(INTERACTIVE)) return;
    // Selecting text in a row is not a click on it.
    if (window.getSelection?.()?.toString()) return;
    ctx.onOpen?.(row);
  };
}

/** The headline of a holding: a real button when the details can be opened, so the keyboard reaches it. */
function HoldingTitle(props: { row: HoldingRow; ctx: RowContext; className: string }) {
  if (props.row.holding.unconfirmed !== true) return <HoldingTitleText {...props} />;
  return (
    <>
      <HoldingTitleText {...props} />
      <span
        className="block w-full text-xs text-cp-loss"
        data-testid="unconfirmed-holding"
        title="A newer statement leaves this holding out, and nothing on record shows a sale. It is still counted in your totals."
      >
        Not in your newest statement
      </span>
    </>
  );
}

function HoldingTitleText({ row, ctx, className }: { row: HoldingRow; ctx: RowContext; className: string }) {
  if (!ctx.onOpen) {
    return (
      <span className={className} title={row.title}>
        {row.title}
      </span>
    );
  }
  return (
    <button
      type="button"
      data-open-details
      aria-expanded={ctx.isOpen?.(row) ?? false}
      title={`${row.title}: see details`}
      onClick={() => ctx.onOpen?.(row)}
      className={`${className} cursor-pointer border-0 bg-transparent p-0 text-left hover:text-cp-accent`}
    >
      {row.title}
    </button>
  );
}

/** Gain of one row as two lines, or "Cost unknown" with its explanation. Never a made-up zero. */
export function GainText({ row, currency, inline = false }: { row: HoldingRow; currency: string; inline?: boolean }) {
  if (row.gainBase === null) {
    return (
      <span className="text-xs text-cp-muted" title={COST_UNKNOWN_HINT} data-cost-unknown>
        <span className="cursor-help underline decoration-dotted underline-offset-2">{COST_UNKNOWN}</span>
        <span className="sr-only">. {COST_UNKNOWN_HINT}</span>
      </span>
    );
  }
  const [amount, rate] = rowTexts(row, currency).gain;
  if (inline) {
    return (
      <span className={toneClass(row.gainBase)}>
        {amount}
        {rate && ` (${rate})`}
      </span>
    );
  }
  return (
    <span className={toneClass(row.gainBase)}>
      <span className="block font-medium">{amount}</span>
      {rate && <span className="block text-xs">{rate}</span>}
    </span>
  );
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

function RowActions({ row, ctx, size }: { row: HoldingRow; ctx: RowContext; size: 'touch' | 'compact' | 'snug' }) {
  const box = size === 'touch' ? 'h-10 w-10' : size === 'snug' ? 'h-7 w-7' : 'h-8 w-8';
  // A holding that a connection or a statement keeps up to date would come
  // back on its next sync, so only one typed in by hand can be deleted. An
  // older server sends no account type: the button stays, the server decides.
  const type = row.holding.accountType;
  const canDelete = type == null || type === 'manual';
  return (
    <span className="inline-flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => ctx.onEdit(row.holding)}
        aria-label={`Edit ${row.title}`}
        title="Edit holding"
        className={`inline-flex ${box} items-center justify-center rounded-cp bg-transparent text-cp-muted transition-colors hover:bg-cp-canvas hover:text-cp-accent`}
      >
        <AppIcon name="edit" size={16} color="currentColor" />
      </button>
      {canDelete && (
        <button
          type="button"
          onClick={() => ctx.onDelete(row.symbol)}
          aria-label={`Delete ${row.title}`}
          title="Delete holding"
          className={`inline-flex ${box} items-center justify-center rounded-cp bg-transparent text-cp-muted transition-colors hover:bg-cp-canvas hover:text-cp-loss`}
        >
          <AppIcon name="trash" size={16} color="currentColor" />
        </button>
      )}
    </span>
  );
}

/**
 * Who the holding is: logo, headline and one muted line under it.
 *
 * The headline is the ticker, or the fund's name when the API's symbol is an
 * internal code. The second line carries the sector tag, the full name and,
 * when rows are not grouped by account, the account. A per-row control for
 * the sector belongs here, in place of (or beside) `SectorTag`.
 */
function HoldingIdentity({ row, ctx }: { row: HoldingRow; ctx: RowContext }) {
  const account = ctx.groupBy === 'account' ? '' : row.account.label;
  const detail = [row.subtitle, account].filter(Boolean).join(' · ');
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Logo src={row.holding.logoUrl} name={row.name} />
      <span className="min-w-0 flex-1">
        <HoldingTitle row={row} ctx={ctx} className="block max-w-full truncate font-medium text-cp-text" />
        {(row.sector || canSetSector(row, ctx) || detail) && (
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5">
            <SectorTag row={row} ctx={ctx} />
            {detail && (
              <span className="min-w-0 truncate text-xs text-cp-muted" title={detail}>
                {detail}
              </span>
            )}
          </span>
        )}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------- table */

function SortHeader({
  column,
  sort,
  onSort,
  align = 'right',
  quiet = false,
  children,
}: {
  column: SortColumn;
  sort: HoldingsSort;
  onSort: (sort: HoldingsSort) => void;
  align?: 'left' | 'right';
  /** A header kept for screen readers under the one visible header: the name alone, no button. */
  quiet?: boolean;
  children: ReactNode;
}) {
  const active = sort.column === column;
  if (quiet) return <th scope="col">{children}</th>;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`overflow-hidden py-0 text-xs font-medium ${align === 'right' ? 'px-2 text-right' : 'px-3 text-left'}`}
    >
      <button
        type="button"
        onClick={() => onSort(nextSort(sort, column))}
        className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap bg-transparent font-medium hover:text-cp-text ${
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
  /** Columns and their widths, planned once for every table on the page (`planTable`). */
  plan: TablePlan;
  sort: HoldingsSort;
  onSort: (sort: HoldingsSort) => void;
  caption: string;
  /**
   * 'full': header and rows. 'header': the column header alone, shown once
   * above every group. 'rows': the rows, with the header kept for screen
   * readers only (no sort buttons: the one visible header sorts).
   */
  part?: 'full' | 'header' | 'rows';
}

const numberCell = 'whitespace-nowrap px-2 py-2.5 text-right tabular-nums';
const plainHeader = 'px-2 text-xs font-medium text-cp-muted';

/**
 * Desktop table. Fixed layout with planned widths: each number column is as
 * wide as its longest value, so cells cannot overlap, and the columns line up
 * across the groups. If the box is ever narrower than the plan, the table
 * keeps its width and scrolls inside the box.
 */
export function HoldingsTableView({ rows, ctx, plan, sort, onSort, caption, part = 'full' }: TableProps) {
  const has = (column: TableColumn) => plan.columns.includes(column);
  const quiet = part === 'rows';
  return (
    <div className="relative overflow-x-auto">
      <table
        data-holdings-table={plan.density}
        className="w-full table-fixed border-collapse text-sm tabular-nums"
        style={{ minWidth: plan.minWidthCss }}
      >
        <colgroup>
          {plan.columns.map((column) => (
            <col key={column} style={column === 'holding' ? undefined : { width: columnCss(plan.widths[column]) }} />
          ))}
        </colgroup>
        <caption className="sr-only">{caption}</caption>
        <thead className={quiet ? 'sr-only' : undefined} data-holdings-head={part}>
          <tr className={part === 'header' ? 'bg-cp-canvas' : 'border-b border-cp-border bg-cp-canvas'}>
            <SortHeader column="symbol" sort={sort} onSort={onSort} quiet={quiet} align="left">
              Holding
            </SortHeader>
            <SortHeader column="shares" sort={sort} onSort={onSort} quiet={quiet}>
              Qty
            </SortHeader>
            <SortHeader column="price" sort={sort} onSort={onSort} quiet={quiet}>
              Price
            </SortHeader>
            {has('today') && (
              <SortHeader column="today" sort={sort} onSort={onSort} quiet={quiet}>
                Today
              </SortHeader>
            )}
            <SortHeader column="value" sort={sort} onSort={onSort} quiet={quiet}>
              Value
            </SortHeader>
            {has('share') && (
              <th scope="col" className={`${plainHeader} text-left`}>
                Share
              </th>
            )}
            <SortHeader column="gain" sort={sort} onSort={onSort} quiet={quiet}>
              Gain
            </SortHeader>
            {has('line') && (
              <th scope="col" className={`${plainHeader} whitespace-nowrap text-right`}>
                {ctx.linePeriod}
              </th>
            )}
            <th scope="col" className="px-2 text-right text-xs font-medium text-cp-muted">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const texts = rowTexts(row, ctx.currency);
            return (
              <tr
                key={row.id}
                data-holding-row={row.symbol}
                data-open={ctx.isOpen?.(row) ? '' : undefined}
                onClick={rowClick(row, ctx)}
                className={`border-b border-cp-border last:border-b-0 ${ctx.onOpen ? 'cursor-pointer' : ''} ${
                  ctx.isOpen?.(row) ? 'bg-cp-accent-soft' : 'hover:bg-cp-canvas'
                }`}
              >
                <th scope="row" className="overflow-hidden px-3 py-2.5 text-left font-normal">
                  <HoldingIdentity row={row} ctx={ctx} />
                </th>
                <td className={`${numberCell} text-cp-text`}>{texts.qty}</td>
                <td className={numberCell}>
                  <span className="block text-cp-text">{texts.price[0]}</span>
                  <span className="block text-xs text-cp-muted" title={row.costKnown ? undefined : COST_UNKNOWN_HINT}>
                    {texts.price[1]}
                  </span>
                </td>
                {has('today') && (
                  <td className={numberCell}>
                    <TodayChange value={row.dayPercent} />
                  </td>
                )}
                <td className={numberCell}>
                  <span className="block font-medium text-cp-text">{texts.value[0]}</span>
                  {texts.value[1] && <span className="block text-xs text-cp-muted">{texts.value[1]}</span>}
                </td>
                {has('share') && (
                  <td className="px-2 py-2.5 text-left text-[13px] text-cp-text">
                    <ShareBar row={row} scale={ctx.sectorScale} />
                  </td>
                )}
                <td className={numberCell}>
                  <GainText row={row} currency={ctx.currency} />
                </td>
                {has('line') && (
                  <td className="px-2 py-2.5 text-right">
                    <PriceLine line={ctx.lineOf(row.priceKey)} width={LINE_WIDTH[plan.density]} className="justify-end align-middle" />
                  </td>
                )}
                <td className="whitespace-nowrap px-2 py-2.5 text-right">
                  <RowActions row={row} ctx={ctx} size={plan.density === 'snug' ? 'snug' : 'compact'} />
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

function Fact({ label, children, title }: { label: string; children: ReactNode; title?: string }) {
  return (
    <div className="min-w-0" title={title}>
      <dt className="text-cp-muted">{label}</dt>
      <dd className="m-0 break-words tabular-nums text-cp-text">{children}</dd>
    </div>
  );
}

/**
 * One holding as a stacked block: the key numbers without a sideways-scrolling
 * grid. Used for every row on a phone and for the Tiles view. Numbers wrap
 * onto their own line rather than being cut short.
 */
export function HoldingCard({ row, ctx, framed = false }: { row: HoldingRow; ctx: RowContext; framed?: boolean }) {
  const { holding } = row;
  const texts = rowTexts(row, ctx.currency);
  const account = ctx.groupBy === 'account' ? '' : row.account.label;
  const sub = [row.subtitle, account].filter(Boolean).join(' · ');
  return (
    <div
      data-holding={row.symbol}
      data-open={ctx.isOpen?.(row) ? '' : undefined}
      onClick={rowClick(row, ctx)}
      className={`flex min-w-0 flex-col gap-2 p-4 ${ctx.onOpen ? 'cursor-pointer' : ''} ${
        framed ? `h-full rounded-cp-md border ${ctx.isOpen?.(row) ? 'border-cp-accent' : 'border-cp-border'} bg-cp-card` : ctx.isOpen?.(row) ? 'bg-cp-accent-soft' : ''
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <Logo src={holding.logoUrl} name={row.name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <HoldingTitle row={row} ctx={ctx} className="min-w-0 break-words text-[15px] font-medium text-cp-text" />
            <SectorTag row={row} ctx={ctx} />
          </div>
          {sub && (
            <div className="line-clamp-2 break-words text-xs text-cp-muted" title={sub}>
              {sub}
            </div>
          )}
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <div className="text-[15px] font-medium text-cp-text">{texts.value[0]}</div>
          <div className="text-xs">
            <GainText row={row} currency={ctx.currency} inline />
          </div>
        </div>
      </div>

      <dl className="m-0 grid gap-x-3 gap-y-1 text-xs [grid-template-columns:repeat(auto-fit,minmax(6.5rem,1fr))]">
        <Fact label="Qty">{texts.qty}</Fact>
        <Fact label="Price">{texts.price[0]}</Fact>
        <Fact label="Avg cost" title={row.costKnown ? undefined : COST_UNKNOWN_HINT}>
          {texts.price[1].replace(/^avg /, '')}
        </Fact>
        {ctx.showToday && (
          <Fact label="Today">
            <TodayChange value={row.dayPercent} />
          </Fact>
        )}
        {texts.value[1] && <Fact label={`Value in ${row.currency}`}>{texts.value[1]}</Fact>}
        {ctx.showLine && (
          <Fact label={ctx.linePeriod}>
            <PriceLine line={ctx.lineOf(row.priceKey)} width={64} height={20} withPercent />
          </Fact>
        )}
      </dl>

      <div className="mt-auto flex items-center gap-3">
        <div className="min-w-0 flex-1 text-xs text-cp-text">
          <div className="mb-0.5 text-cp-muted">Share of total</div>
          <ShareBar row={row} scale={ctx.sectorScale} />
        </div>
        <RowActions row={row} ctx={ctx} size="touch" />
      </div>
    </div>
  );
}
