/** A filter group shows this many chips until "+N more" is pressed. */
export const MAX_CHIPS = 5;

/**
 * The chips to show while a group is collapsed: the first `max`, except that a
 * selected chip further down the list takes the last place, so the filter in
 * force is always on screen.
 */
export function collapsedChips<T extends { selected: boolean }>(items: readonly T[], max = MAX_CHIPS): T[] {
  if (items.length <= max) return [...items];
  const head = items.slice(0, max);
  const hiddenSelected = items.slice(max).filter((item) => item.selected);
  if (hiddenSelected.length === 0) return head;
  const kept = head.filter((item) => item.selected);
  const fill = head.filter((item) => !item.selected).slice(0, Math.max(0, max - kept.length - hiddenSelected.length));
  // Keep the list's own order.
  const chosen = new Set([...kept, ...fill, ...hiddenSelected].slice(0, Math.max(max, kept.length + hiddenSelected.length)));
  return items.filter((item) => chosen.has(item));
}
