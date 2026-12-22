import type { Holding } from '@/types/portfolio';
import { holdingMoney, type HoldingMoneyFields } from '@/lib/portfolio/portfolioStats';

export interface HoldingMetrics {
  currentValue: number;
  /** Null: the cost is not known. */
  totalCost: number | null;
  /** The API's `pnl` when it sends one, otherwise value minus cost. Null: the cost is not known. */
  gainLoss: number | null;
  /** Null: the cost is not known or not positive. */
  gainLossPercent: number | null;
  costKnown: boolean;
}

/**
 * Value and gain of one holding in its own currency, read by the shared
 * `holdingMoney` (the Overview reads the same function): the API's `pnl` when
 * present, and no gain at all for a holding whose cost is unknown.
 */
export function holdingMetrics(h: Holding | HoldingMoneyFields): HoldingMetrics {
  const money = holdingMoney(h);
  return {
    currentValue: money.value,
    totalCost: money.cost,
    gainLoss: money.gain,
    gainLossPercent: money.gainPercent,
    costKnown: money.costKnown,
  };
}
