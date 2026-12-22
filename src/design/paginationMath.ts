/** Pure page arithmetic for `Pagination`. Pages are counted from 1. */

export const PAGE_GAP = 'gap' as const;
export type PageItem = number | typeof PAGE_GAP;

export function pageCountOf(total: number, pageSize: number): number {
  if (!(total > 0) || !(pageSize > 0)) return 1;
  return Math.ceil(total / pageSize);
}

/** The page to show for a wanted page: a whole number within 1 and the last page. */
export function clampPage(page: number, pageCount: number): number {
  const whole = Number.isFinite(page) ? Math.floor(page) : 1;
  return Math.min(Math.max(1, whole), Math.max(1, pageCount));
}

/** First and last row of the page, counted from 1 ("Showing 26 to 50"). Both 0 when there are no rows. */
export function pageRange(page: number, pageSize: number, total: number): { from: number; to: number } {
  if (!(total > 0)) return { from: 0, to: 0 };
  const current = clampPage(page, pageCountOf(total, pageSize));
  const from = (current - 1) * pageSize + 1;
  return { from, to: Math.min(total, from + pageSize - 1) };
}

/** The rows of one page. */
export function pageSlice<T>(rows: readonly T[], page: number, pageSize: number): T[] {
  const { from, to } = pageRange(page, pageSize, rows.length);
  return from === 0 ? [] : rows.slice(from - 1, to);
}

/** The page that still shows the first row of the current page after the page size changes. */
export function pageAfterResize(page: number, oldSize: number, newSize: number): number {
  if (!(oldSize > 0) || !(newSize > 0)) return 1;
  return Math.floor(((Math.max(1, page) - 1) * oldSize) / newSize) + 1;
}

/**
 * The numbered buttons: always the first and last page, the current page with
 * `siblings` on each side, and a gap where pages are left out. A gap never
 * stands for a single page (that page is shown instead), and the list has the
 * same length on every page so the buttons do not jump about.
 *
 *   pageItems(1, 8)  -> 1 2 3 4 5 … 8
 *   pageItems(5, 12) -> 1 … 4 5 6 … 12
 */
export function pageItems(page: number, pageCount: number, siblings = 1): PageItem[] {
  const count = Math.max(1, Math.floor(pageCount));
  const current = clampPage(page, count);
  // first + last + current + siblings on both sides + two gaps
  const slots = siblings * 2 + 5;
  if (count <= slots) return Array.from({ length: count }, (_, index) => index + 1);

  const edge = siblings * 2 + 3; // pages shown at an end when the current page is near it
  if (current <= edge - 1) {
    return [...Array.from({ length: edge }, (_, index) => index + 1), PAGE_GAP, count];
  }
  if (current >= count - edge + 2) {
    return [1, PAGE_GAP, ...Array.from({ length: edge }, (_, index) => count - edge + 1 + index)];
  }
  const middle = Array.from({ length: siblings * 2 + 1 }, (_, index) => current - siblings + index);
  return [1, PAGE_GAP, ...middle, PAGE_GAP, count];
}
