/**
 * Column widths of the holdings table, worked out from what the cells will
 * actually print, so a long quantity or a six-digit price can never run into
 * the next column.
 *
 * The table uses a fixed layout (the same widths for every group on the page,
 * so the columns line up from card to card). A fixed layout does not look at
 * the content, which is how "13,780.723" came to sit on top of the price: the
 * quantity column was a constant 60px. Here every numeric column is as wide as
 * its longest value on the page, measured in `ch` (the width of a digit; the
 * cells use tabular numbers, so every digit is exactly one `ch`).
 *
 * When the columns do not fit the space, the table first drops to a narrower
 * set of columns, and below that the page shows stacked rows instead.
 */

/** Font sizes the cells print in, in px. */
const BASE = 14;
const SMALL = 12;
/** Left plus right padding of a number cell (px-2). */
const CELL_PAD = 16;

/**
 * Width of a string in `ch` of the 14px cell font, erring wide. A digit is one
 * `ch`. Capitals, currency signs and other symbols can be wider than a digit;
 * lower-case letters and punctuation are not.
 */
export function textUnits(text: string, fontPx: number = BASE): number {
  let units = 0;
  for (const char of text) {
    if (char >= '0' && char <= '9') units += 1;
    else if (char === ',' || char === '.' || char === ' ' || char === ':' || char === '(' || char === ')') units += 0.7;
    else if (char >= 'a' && char <= 'z') units += 0.95;
    else units += 1.3;
  }
  return units * (fontPx / BASE);
}

export const TABLE_COLUMNS = ['holding', 'qty', 'price', 'today', 'value', 'share', 'gain', 'line', 'actions'] as const;
export type TableColumn = (typeof TABLE_COLUMNS)[number];

/** What one row prints in each measured column: the lines of the cell, top first. */
export interface RowTexts {
  qty: string;
  /** Price, and under it the average cost. */
  price: [string, string];
  /** Value in the display currency, and under it the value in the holding's own currency (or ''). */
  value: [string, string];
  /** Gain and gain percent, or the "cost unknown" text and ''. */
  gain: [string, string];
}

export interface ColumnWidth {
  /** Part of the width that scales with the font, in `ch`. */
  ch: number;
  /** Fixed part in px (padding, icons, the line's own width). */
  px: number;
}

/**
 * 'snug' and 'compact' are for a list with a panel beside it: a narrower name
 * and no share bar. 'snug' keeps the price line; 'compact' drops it too.
 */
export type TableDensity = 'wide' | 'narrow' | 'snug' | 'compact';

export interface TablePlan {
  density: TableDensity;
  columns: TableColumn[];
  widths: Partial<Record<TableColumn, ColumnWidth>>;
  /** Smallest width the table can be drawn at, in px (estimated from `ch`). */
  minWidth: number;
  /** The same as a CSS length, exact in the browser's own `ch`. */
  minWidthCss: string;
}

/** One `ch` of the 14px cell font in px, a little over the real figure so plans err wide. */
export const CH_PX = 8.9;
/** Room the holding's name needs at the least. */
export const HOLDING_MIN_PX = 220;
export const LINE_WIDTH = { wide: 80, narrow: 64, snug: 48, compact: 48 } as const;
/** The name gets less room in the compact table. */
const HOLDING_COMPACT_PX = 190;
/** With the price line kept beside a side panel, the name gives up a little more. */
const HOLDING_SNUG_PX = 176;
/** Two 28px icon buttons instead of two 32px ones. */
const ACTIONS_SNUG_PX = 70;

const HEADER_ICON = 20; // sort arrow and its gap
const header = (label: string): number => textUnits(label, SMALL);
const pair = (lines: readonly [string, string]) => Math.max(textUnits(lines[0]), textUnits(lines[1], SMALL));

interface PlanOptions {
  showToday: boolean;
  showLine: boolean;
}

function widthsFor(rows: readonly RowTexts[], density: TableDensity): Record<Exclude<TableColumn, 'holding'>, ColumnWidth> {
  const longest = (label: string, measure: (row: RowTexts) => number): ColumnWidth => {
    let ch = 0;
    for (const row of rows) ch = Math.max(ch, measure(row));
    const head = header(label);
    // One `ch` of slack: the estimate must never be the reason two cells touch.
    return ch + 1 >= head + HEADER_ICON / CH_PX
      ? { ch: Math.ceil((ch + 1) * 10) / 10, px: CELL_PAD }
      : { ch: Math.ceil(head * 10) / 10, px: CELL_PAD + HEADER_ICON };
  };
  return {
    qty: longest('Qty', (row) => textUnits(row.qty)),
    price: longest('Price', (row) => pair(row.price)),
    // "↑ 12.3%": an arrow and a percentage.
    today: { ch: 6.5, px: CELL_PAD + 16 },
    value: longest('Value', (row) => pair(row.value)),
    // A bar and the percentage ("100.0%").
    share: { ch: 6.5, px: CELL_PAD + 44 },
    gain: longest('Gain', (row) => pair(row.gain)),
    line: { ch: 0, px: LINE_WIDTH[density] + CELL_PAD },
    actions: { ch: 0, px: density === 'snug' ? ACTIONS_SNUG_PX : 76 },
  };
}

function plan(rows: readonly RowTexts[], density: TableDensity, options: PlanOptions): TablePlan {
  const all = widthsFor(rows, density);
  const columns = TABLE_COLUMNS.filter((column) => {
    if (column === 'today') return options.showToday;
    if (column === 'line') return options.showLine && density !== 'compact';
    if (column === 'share') return density === 'wide';
    return true;
  });
  const widths: TablePlan['widths'] = {};
  let ch = 0;
  let px = density === 'snug' ? HOLDING_SNUG_PX : density === 'compact' ? HOLDING_COMPACT_PX : HOLDING_MIN_PX;
  for (const column of columns) {
    if (column === 'holding') continue;
    widths[column] = all[column];
    ch += all[column].ch;
    px += all[column].px;
  }
  return {
    density,
    columns,
    widths,
    minWidth: Math.ceil(ch * CH_PX + px),
    minWidthCss: `calc(${Number(ch.toFixed(1))}ch + ${px}px)`,
  };
}

/**
 * The widest set of columns that fits `available` px, or null when not even
 * the compact set fits (the caller then shows stacked rows). `available` 0
 * means "not measured yet": the wide set.
 */
export function planTable(rows: readonly RowTexts[], available: number, options: PlanOptions): TablePlan | null {
  const wide = plan(rows, 'wide', options);
  if (!(available > 0) || wide.minWidth <= available) return wide;
  const narrow = plan(rows, 'narrow', options);
  if (narrow.minWidth <= available) return narrow;
  if (options.showLine) {
    const snug = plan(rows, 'snug', options);
    if (snug.minWidth <= available) return snug;
  }
  const compact = plan(rows, 'compact', options);
  return compact.minWidth <= available ? compact : null;
}

export function columnCss(width: ColumnWidth | undefined): string | undefined {
  if (!width) return undefined;
  return width.ch > 0 ? `calc(${width.ch}ch + ${width.px}px)` : `${width.px}px`;
}
