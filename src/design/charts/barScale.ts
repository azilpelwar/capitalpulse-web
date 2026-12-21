const AXIS_LABEL_WIDTH = 44;

/** Round up to 1, 2, 2.5 or 5 times a power of ten, so the axis ends on a tidy number. */
export function niceCeil(value: number): number {
  if (!(value > 0)) return 0;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const fraction = value / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/** Show every n-th x label so they do not collide. */
export function labelStep(count: number, plotWidth: number): number {
  if (count <= 0) return 1;
  const room = plotWidth > 0 ? Math.max(2, Math.floor(plotWidth / AXIS_LABEL_WIDTH)) : 6;
  return Math.max(1, Math.ceil(count / room));
}
