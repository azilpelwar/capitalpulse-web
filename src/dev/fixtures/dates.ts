/** Dates relative to "now", so the sample data never looks stale. */
const DAY = 24 * 60 * 60 * 1000;

export function daysAgo(days: number, base: Date = new Date()): Date {
  return new Date(base.getTime() - days * DAY);
}

/** YYYY-MM-DD */
export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isoDaysAgo(days: number): string {
  return isoDate(daysAgo(days));
}

export function isoTimeAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

/** Deterministic pseudo-random number in [0, 1) for index `i` (no Math.random: stable screenshots). */
export function noise(i: number, seed = 1): number {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}
