import { cloneElement, type ReactElement } from 'react';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';

/**
 * Re-renders a page when "hide amounts" flips. The money formatters read the
 * flag directly, so a fresh render is all a page needs; cloning gives the page
 * a new props object so React does not bail out on the stable route element.
 */
export function AmountsAware({ children }: { children: ReactElement }) {
  useAmountsHidden();
  return cloneElement(children);
}
