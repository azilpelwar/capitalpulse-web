/** Pure arithmetic of `Sparkline`: the change over the window, its wording, and the line's points. */

export interface SparklineChange {
  /** Last value over first, in percent. Null: fewer than two values, or the first is not positive. */
  percent: number | null;
  direction: 'up' | 'down' | 'flat';
}

const usable = (values: readonly number[]) => values.filter((value) => Number.isFinite(value));

/** Change from the first to the last value. A move that rounds to 0.0% is flat. */
export function sparklineChange(values: readonly number[]): SparklineChange {
  const list = usable(values);
  const first = list[0];
  const last = list[list.length - 1];
  if (list.length < 2 || first === undefined || last === undefined || !(first > 0)) {
    return { percent: null, direction: last !== undefined && first !== undefined && last !== first ? (last > first ? 'up' : 'down') : 'flat' };
  }
  const percent = ((last - first) / first) * 100;
  const rounded = Number(percent.toFixed(1));
  return { percent, direction: rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat' };
}

/** "up 4.2% in 30 days" / "down 1.0% in 30 days" / "level over 30 days". */
export function sparklineLabel(values: readonly number[], period: string): string {
  const { percent, direction } = sparklineChange(values);
  if (direction === 'flat') return `level over ${period}`;
  return percent === null ? `${direction} over ${period}` : `${direction} ${Math.abs(percent).toFixed(1)}% in ${period}`;
}

/** The polyline's points for the values, inside a `width` by `height` box with `pad` kept clear. */
export function sparklinePoints(values: readonly number[], width: number, height: number, pad = 2): string {
  const list = usable(values);
  if (list.length === 0) return '';
  const min = Math.min(...list);
  const max = Math.max(...list);
  const span = max - min;
  const innerW = Math.max(0, width - pad * 2);
  const innerH = Math.max(0, height - pad * 2);
  const step = list.length > 1 ? innerW / (list.length - 1) : 0;
  return list
    .map((value, index) => {
      const x = pad + step * index;
      // A level series sits on the middle line.
      const y = span > 0 ? pad + innerH - ((value - min) / span) * innerH : pad + innerH / 2;
      return `${Number(x.toFixed(2))},${Number(y.toFixed(2))}`;
    })
    .join(' ');
}
