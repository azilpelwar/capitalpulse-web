import { useSyncExternalStore } from 'react';
import {
  isAmountsHidden,
  subscribeToAmountsHidden,
  toggleAmountsHidden,
} from '@/design/amountVisibility';

/**
 * Current "hide amounts" state. Call it in a page (or any component that
 * formats money) so the page re-renders with masked values when it flips.
 */
export function useAmountsHidden(): { hidden: boolean; toggle: () => void } {
  const hidden = useSyncExternalStore(subscribeToAmountsHidden, isAmountsHidden, isAmountsHidden);
  return { hidden, toggle: toggleAmountsHidden };
}
