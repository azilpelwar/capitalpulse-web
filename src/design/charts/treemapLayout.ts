/**
 * Squarified treemap layout (Bruls, Huizing, van Wijk). Pure: numbers in, rectangles out.
 * Tiles are placed largest first; each row is laid along the shorter side of the
 * space that is left, and grows while that keeps its tiles closer to square.
 */
export interface TreemapRect<T> {
  item: T;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Sized<T> {
  item: T;
  area: number;
}

/** Worst aspect ratio in a row of the given areas laid along a side of length `side`. */
function worstRatio(areas: readonly number[], side: number): number {
  const sum = areas.reduce((total, area) => total + area, 0);
  if (sum <= 0 || side <= 0) return Number.POSITIVE_INFINITY;
  const max = Math.max(...areas);
  const min = Math.min(...areas);
  const sideSq = side * side;
  const sumSq = sum * sum;
  return Math.max((sideSq * max) / sumSq, sumSq / (sideSq * min));
}

/**
 * Lay `items` out in a `width` x `height` box, area proportional to `getValue(item)`.
 * Items with a value that is not a positive finite number are left out.
 * The result is sorted largest first and tiles the box exactly (no gaps, no overlap).
 */
export function squarify<T>(
  items: readonly T[],
  width: number,
  height: number,
  getValue: (item: T) => number,
): TreemapRect<T>[] {
  if (!(width > 0) || !(height > 0)) return [];

  const valued = items
    .map((item) => ({ item, value: Number(getValue(item)) }))
    .filter((entry) => Number.isFinite(entry.value) && entry.value > 0)
    .sort((a, b) => b.value - a.value);
  const total = valued.reduce((sum, entry) => sum + entry.value, 0);
  if (total <= 0) return [];

  const scale = (width * height) / total;
  const queue: Sized<T>[] = valued.map((entry) => ({ item: entry.item, area: entry.value * scale }));
  const rects: TreemapRect<T>[] = [];

  // Free space still to fill.
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;

  let index = 0;
  while (index < queue.length) {
    const side = Math.min(w, h);
    const row: Sized<T>[] = [];
    let rowAreas: number[] = [];

    while (index < queue.length) {
      const next = queue[index] as Sized<T>;
      const withNext = [...rowAreas, next.area];
      if (row.length === 0 || worstRatio(withNext, side) <= worstRatio(rowAreas, side)) {
        row.push(next);
        rowAreas = withNext;
        index += 1;
      } else {
        break;
      }
    }

    const rowArea = rowAreas.reduce((sum, area) => sum + area, 0);
    const isLastRow = index >= queue.length;
    if (w >= h) {
      // Column on the left, tiles stacked top to bottom.
      const columnWidth = isLastRow ? w : rowArea / h;
      let offset = y;
      row.forEach((entry, position) => {
        const tileHeight = position === row.length - 1 ? y + h - offset : entry.area / columnWidth;
        rects.push({ item: entry.item, x, y: offset, width: columnWidth, height: tileHeight });
        offset += tileHeight;
      });
      x += columnWidth;
      w -= columnWidth;
    } else {
      // Row on top, tiles left to right.
      const rowHeight = isLastRow ? h : rowArea / w;
      let offset = x;
      row.forEach((entry, position) => {
        const tileWidth = position === row.length - 1 ? x + w - offset : entry.area / rowHeight;
        rects.push({ item: entry.item, x: offset, y, width: tileWidth, height: rowHeight });
        offset += tileWidth;
      });
      y += rowHeight;
      h -= rowHeight;
    }
  }

  return rects;
}
