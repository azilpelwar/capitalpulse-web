import { describe, expect, it } from 'vitest';
import {
  CATEGORY_META,
  CATEGORY_SHADES,
  SPENDING_CATEGORIES,
  categoryLabel,
  categoryShade,
  categoryShortLabel,
  isKnownCategory,
  isSpendingCategory,
} from '@/features/spending/categories';

describe('spending categories', () => {
  it('covers every contract category with a label and a short label', () => {
    expect(SPENDING_CATEGORIES).toHaveLength(13);
    for (const c of SPENDING_CATEGORIES) {
      expect(CATEGORY_META[c].label.length).toBeGreaterThan(0);
      expect(CATEGORY_META[c].short.length).toBeLessThanOrEqual(8);
    }
  });

  it('formats known categories and falls back to Other', () => {
    expect(categoryLabel('bills')).toBe('Bills & utilities');
    expect(categoryShortLabel('subscriptions')).toBe('Subs');
    expect(categoryLabel('crypto')).toBe('Other');
    expect(categoryShortLabel('')).toBe('Other');
  });

  it('labels contain no emoji or pictographs', () => {
    const pictograph = /\p{Extended_Pictographic}/u;
    for (const meta of Object.values(CATEGORY_META)) {
      expect(pictograph.test(meta.label)).toBe(false);
      expect(pictograph.test(meta.short)).toBe(false);
    }
  });

  it('guards category strings', () => {
    expect(isSpendingCategory('dining')).toBe(true);
    expect(isSpendingCategory('toString')).toBe(false);
    expect(isSpendingCategory(3)).toBe(false);
  });

  it('shades come from CSS variables (no hex) and clamp by rank', () => {
    for (const shade of CATEGORY_SHADES) {
      expect(shade).toContain('var(--cp-text)');
      expect(shade).not.toMatch(/#[0-9a-f]{3,6}/i);
    }
    expect(categoryShade(0)).toBe(CATEGORY_SHADES[0]);
    expect(categoryShade(99)).toBe(CATEGORY_SHADES[CATEGORY_SHADES.length - 1]);
    expect(categoryShade(-1)).toBe(CATEGORY_SHADES[0]);
  });

  it('labels custom categories and falls back to Other for unknown keys', () => {
    const custom = [
      { key: 'c_kids', label: 'Kids' },
      { key: 'c_car_parking', label: 'Car & parking' },
    ];
    expect(categoryLabel('c_kids', custom)).toBe('Kids');
    expect(categoryShortLabel('c_kids', custom)).toBe('Kids');
    expect(categoryShortLabel('c_car_parking', custom)).toBe('Car & p…');
    expect(categoryLabel('c_gone', custom)).toBe('Other');
    expect(isKnownCategory('c_kids', custom)).toBe(true);
    expect(isKnownCategory('c_gone', custom)).toBe(false);
    expect(isKnownCategory('dining')).toBe(true);
  });
});
