import { createContext, useContext } from 'react';

/** What the purchase rows need from the Spending page's list frame. */
export interface PurchaseListContextValue {
  currency: string;
  /** Spend and count per day over every row that matches the filters (not just the rows on screen). */
  dayTotals: ReadonlyMap<string, { total: number; count: number }>;
  /** Shown instead of the list when no row matches. */
  emptyText: string;
}

export const PurchaseListContext = createContext<PurchaseListContextValue | null>(null);

/** null outside the Spending page's list frame (kiosk, isolated tests). */
export function usePurchaseListContext(): PurchaseListContextValue | null {
  return useContext(PurchaseListContext);
}
