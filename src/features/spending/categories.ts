import type { AppIconName } from '@/design/Icons';
import type { CustomCategory, SpendingCategory } from '@/features/spending/contract';

export interface CategoryMeta {
  /** Full label for lists and the signed-in page. */
  label: string;
  /** Short label (≤ 8 chars) for compact and kiosk layouts. */
  short: string;
  /** No two share one, so the icon alone tells them apart. */
  icon: AppIconName;
}

export const CATEGORY_META: Record<SpendingCategory, CategoryMeta> = {
  housing: { label: 'Rent & mortgage', short: 'Housing', icon: 'home' },
  groceries: { label: 'Groceries', short: 'Grocery', icon: 'basket' },
  dining: { label: 'Dining', short: 'Dining', icon: 'dining' },
  transport: { label: 'Transport', short: 'Transit', icon: 'car' },
  vehicle: { label: 'Car loan & lease', short: 'Car', icon: 'key' },
  shopping: { label: 'Shopping', short: 'Shopping', icon: 'bag' },
  bills: { label: 'Bills & utilities', short: 'Bills', icon: 'utilities' },
  subscriptions: { label: 'Subscriptions', short: 'Subs', icon: 'repeat' },
  loans: { label: 'Loans', short: 'Loans', icon: 'loan' },
  childcare: { label: 'Childcare & school', short: 'Kids', icon: 'child' },
  travel: { label: 'Travel', short: 'Travel', icon: 'plane' },
  health: { label: 'Health', short: 'Health', icon: 'health' },
  entertainment: { label: 'Entertainment', short: 'Fun', icon: 'film' },
  home: { label: 'Home', short: 'Home', icon: 'couch' },
  personal: { label: 'Personal care', short: 'Personal', icon: 'spa' },
  fees: { label: 'Fees & interest', short: 'Fees', icon: 'invoice' },
  cash: { label: 'Cash withdrawals', short: 'Cash', icon: 'coins' },
  people: { label: 'Payments to people', short: 'People', icon: 'user' },
  other: { label: 'Other', short: 'Other', icon: 'tag' },
};

/** Stable order for the category dropdown. */
export const SPENDING_CATEGORIES = Object.keys(CATEGORY_META) as SpendingCategory[];

export function isSpendingCategory(value: unknown): value is SpendingCategory {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CATEGORY_META, value);
}

/** Option value in the category dropdown that opens "New category". */
export const NEW_CATEGORY_VALUE = '__new__';

/** Built-in key, or one of the user's custom keys. */
export function isKnownCategory(value: unknown, custom: readonly CustomCategory[] = []): value is string {
  return isSpendingCategory(value) || (typeof value === 'string' && custom.some((c) => c.key === value));
}

export function categoryLabel(category: SpendingCategory | string, custom: readonly CustomCategory[] = []): string {
  if (isSpendingCategory(category)) return CATEGORY_META[category].label;
  const own = custom.find((c) => c.key === category);
  return own ? own.label : CATEGORY_META.other.label;
}

/** The icon of a built-in category. null for any other: its name decides (see CategoryIcon). */
export function categoryIcon(category: string | null | undefined): AppIconName | null {
  const key = category || 'other';
  return isSpendingCategory(key) ? CATEGORY_META[key].icon : null;
}

/** Compact label: built-ins have a short form; custom labels are cut to 8 characters. */
export function categoryShortLabel(category: SpendingCategory | string, custom: readonly CustomCategory[] = []): string {
  if (isSpendingCategory(category)) return CATEGORY_META[category].short;
  const own = custom.find((c) => c.key === category);
  if (!own) return CATEGORY_META.other.short;
  return own.label.length > 8 ? `${own.label.slice(0, 7).trimEnd()}…` : own.label;
}
