import { createContext, useContext } from 'react';
import type { DataSlot } from '@/design/dataColors';
import type { AppIconName } from '@/design/Icons';

/** Colour slot, label and icon of each category on the page, shared by the breakdown, the chart and the purchase rows. */
export interface CategoryVisuals {
  slot: (category: string | null | undefined) => DataSlot;
  label: (category: string | null | undefined) => string;
  /** null: the user's own category, whose name decides. */
  icon: (category: string | null | undefined) => AppIconName | null;
}

export const CategoryVisualsContext = createContext<CategoryVisuals | null>(null);

/** null outside the Spending page (kiosk, isolated tests). */
export function useCategoryVisuals(): CategoryVisuals | null {
  return useContext(CategoryVisualsContext);
}
