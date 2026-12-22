import type { TimeBarDifference } from '@/design/charts';
import { formatMoney } from '@/features/spending/format';

export function purchasesNote(count: number): string {
  return `${count} ${count === 1 ? 'purchase' : 'purchases'}`;
}

/** "$12.40 more" / "less" / "same" for the chart read-outs: spending less is the good direction. */
export function spendDifference(currency: string): (value: number, compare: number) => TimeBarDifference {
  return (value, compare) => {
    const diff = value - compare;
    if (Math.abs(diff) < 0.005) return { text: 'same', tone: 'neutral' };
    return diff > 0
      ? { text: `${formatMoney(diff, currency)} more`, tone: 'loss' }
      : { text: `${formatMoney(-diff, currency)} less`, tone: 'gain' };
  };
}
