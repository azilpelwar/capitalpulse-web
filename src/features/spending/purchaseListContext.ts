import { createContext, useContext } from 'react';
import type { InstitutionLogoLookup } from '@/features/connections/useInstitutionLogos';

/** What the purchase rows need from the Spending page's list frame. */
export interface PurchaseListContextValue {
  currency: string;
  /** Spend and count per day over every row that matches the filters (not just the rows on screen). */
  dayTotals: ReadonlyMap<string, { total: number; count: number }>;
  /** Shown instead of the list when no row matches. */
  emptyText: string;
  /** Logo of the bank or card issuer of a purchase, looked up by its card label. */
  institutionLogo?: InstitutionLogoLookup;
}

export const PurchaseListContext = createContext<PurchaseListContextValue | null>(null);

/** null outside the Spending page's list frame (kiosk, isolated tests). */
export function usePurchaseListContext(): PurchaseListContextValue | null {
  return useContext(PurchaseListContext);
}
