import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { CATEGORY_META, SPENDING_CATEGORIES } from '@/features/spending/categories';
import { COUNTS_AS_ICON, kindLabel } from '@/features/spending/countsAs';
import { testVisuals } from '@/features/spending/periodTestFixtures';
import { TransactionIcon } from '@/features/spending/TransactionIcon';
import type { CountsAs } from '@/features/spending/transactionContract';

const iconOf = (countsAs: CountsAs, category: string, visuals = testVisuals) =>
  render(<TransactionIcon tx={{ countsAs, category }} visuals={visuals} />).container.firstElementChild?.getAttribute('data-icon');

describe('TransactionIcon', () => {
  it('never uses one icon for two kinds', () => {
    const icons = [...SPENDING_CATEGORIES.map((key) => CATEGORY_META[key].icon), ...Object.values(COUNTS_AS_ICON)];
    expect(icons.filter((icon, index) => icons.indexOf(icon) !== index)).toEqual([]);
  });

  it('shows the category for spending and refunds', () => {
    expect(iconOf('spending', 'housing')).toBe('home');
    expect(iconOf('refund', 'vehicle')).toBe('key');
    expect(iconOf('spending', '')).toBe('tag');
  });

  it('shows what it counts as where there is no category', () => {
    expect(iconOf('transfer', 'groceries')).toBe('exchange');
    expect(iconOf('unsure', 'other')).toBe('question');
    expect(kindLabel({ countsAs: 'income', category: 'other' }, testVisuals)).toBe('Income');
  });

  it("goes by the name of the user's own category", () => {
    const named = (label: string) => ({ ...testVisuals, label: () => label });
    expect(iconOf('spending', 'c_1', named('Pets'))).toBe('paw');
    expect(iconOf('spending', 'c_1', named('Zorbing'))).toBe('letter');
  });
});
