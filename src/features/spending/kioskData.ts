/** What the kiosk derives from a summary. Pure, so it can be tested without the page. */
import type { SpendingCategoryTotal, SpendingDay, SpendingSummary } from '@/features/spending/contract';
import { createDataColorScale, type DataSlot } from '@/design/dataColors';
import type { AppIconName } from '@/design/Icons';
import { categoryIcon, categoryLabel } from '@/features/spending/categories';

export interface KioskCategoryRow {
  key: string;
  label: string;
  /** null: the user's own category, whose name decides. */
  icon: AppIconName | null;
  slot: DataSlot;
  total: number;
  /** Whole percent of all spend this month; 0 for a category that is a net refund. */
  share: number;
}

/** Row key of the folded tail. Not a category: "Other" is a real category of its own. */
export const REST_KEY = '__rest__';

export function categorySlots(items: readonly SpendingCategoryTotal[]): (category: string) => DataSlot {
  const scale = createDataColorScale(items.map((c) => c.category));
  return (category) => scale.slot(category);
}

/**
 * At most `limit` rows that always add up to the month's total: when there are
 * more categories, the last row sums every one that isn't listed.
 */
export function categoryRows(summary: SpendingSummary, limit: number): KioskCategoryRow[] {
  const { byCategory, customCategories } = summary;
  const slot = categorySlots(byCategory);
  const spent = byCategory.reduce((sum, c) => sum + Math.max(0, c.total), 0);
  const share = (total: number) => (spent > 0 && total > 0 ? Math.round((total / spent) * 100) : 0);

  const shown = byCategory.length > limit ? byCategory.slice(0, limit - 1) : byCategory;
  const rest = byCategory.slice(shown.length);
  const rows: KioskCategoryRow[] = shown.map((c) => ({
    key: c.category,
    label: categoryLabel(c.category, customCategories),
    icon: categoryIcon(c.category),
    slot: slot(c.category),
    total: c.total,
    share: share(c.total),
  }));
  if (rest.length > 0) {
    const total = rest.reduce((sum, c) => sum + c.total, 0);
    rows.push({ key: REST_KEY, label: `${rest.length} more categories`, icon: 'more', slot: 'other', total, share: share(total) });
  }
  return rows;
}

/** Average spend a day over the days before today (today isn't over yet). */
export function averageDay(daily: readonly SpendingDay[]): number | null {
  const past = daily.slice(0, -1);
  if (past.length === 0) return null;
  return past.reduce((sum, d) => sum + d.total, 0) / past.length;
}

/** Spend in the 7 days before the last 7; null when the feed doesn't reach back that far. */
export function previousWeekTotal(daily: readonly SpendingDay[]): number | null {
  if (daily.length < 14) return null;
  return daily.slice(-14, -7).reduce((sum, d) => sum + d.total, 0);
}
