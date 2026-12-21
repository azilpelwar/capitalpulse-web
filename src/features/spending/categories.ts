import type { CustomCategory, SpendingCategory } from '@/features/spending/contract';

export interface CategoryMeta {
  /** Full label for lists and the signed-in page. */
  label: string;
  /** Short label (≤ 8 chars) for compact and kiosk layouts. */
  short: string;
}

export const CATEGORY_META: Record<SpendingCategory, CategoryMeta> = {
  groceries: { label: 'Groceries', short: 'Grocery' },
  dining: { label: 'Dining', short: 'Dining' },
  transport: { label: 'Transport', short: 'Transit' },
  shopping: { label: 'Shopping', short: 'Shopping' },
  bills: { label: 'Bills & utilities', short: 'Bills' },
  subscriptions: { label: 'Subscriptions', short: 'Subs' },
  travel: { label: 'Travel', short: 'Travel' },
  health: { label: 'Health', short: 'Health' },
  entertainment: { label: 'Entertainment', short: 'Fun' },
  home: { label: 'Home', short: 'Home' },
  personal: { label: 'Personal care', short: 'Personal' },
  fees: { label: 'Fees & interest', short: 'Fees' },
  other: { label: 'Other', short: 'Other' },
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

/** Compact label: built-ins have a short form; custom labels are cut to 8 characters. */
export function categoryShortLabel(category: SpendingCategory | string, custom: readonly CustomCategory[] = []): string {
  if (isSpendingCategory(category)) return CATEGORY_META[category].short;
  const own = custom.find((c) => c.key === category);
  if (!own) return CATEGORY_META.other.short;
  return own.label.length > 8 ? `${own.label.slice(0, 7).trimEnd()}…` : own.label;
}

/**
 * Bar shades. Monochrome steps of the text colour so charts stay quiet and
 * flip with the theme (design_system.md: one accent, no multi-colour grids).
 */
export const CATEGORY_SHADES = [
  'color-mix(in srgb, var(--cp-text) 82%, transparent)',
  'color-mix(in srgb, var(--cp-text) 62%, transparent)',
  'color-mix(in srgb, var(--cp-text) 46%, transparent)',
  'color-mix(in srgb, var(--cp-text) 32%, transparent)',
] as const;

/** Shade by rank (0 = biggest category); the long tail shares the lightest step. */
export function categoryShade(rank: number): string {
  const index = Math.min(Math.max(0, Math.floor(rank)), CATEGORY_SHADES.length - 1);
  return CATEGORY_SHADES[index] ?? CATEGORY_SHADES[0];
}
