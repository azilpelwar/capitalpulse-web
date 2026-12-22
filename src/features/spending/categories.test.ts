import { describe, expect, it } from 'vitest';
import {
  CATEGORY_META,
  SPENDING_CATEGORIES,
  categoryLabel,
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
