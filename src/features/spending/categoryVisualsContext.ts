import { createContext, useContext } from 'react';
import type { DataSlot } from '@/design/dataColors';

/** Colour slot and label of each category on the page, shared by the breakdown, the chart and the purchase rows. */
export interface CategoryVisuals {
  slot: (category: string | null | undefined) => DataSlot;
  label: (category: string | null | undefined) => string;
}

export const CategoryVisualsContext = createContext<CategoryVisuals | null>(null);

/** null outside the Spending page (kiosk, isolated tests). */
export function useCategoryVisuals(): CategoryVisuals | null {
  return useContext(CategoryVisualsContext);
}
