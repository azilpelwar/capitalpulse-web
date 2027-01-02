import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { setAmountsHidden } from '@/design/amountVisibility';
import { CategoryDetail } from '@/features/spending/CategoryDetail';
import type { SpendingMonthly } from '@/features/spending/periodContract';
import { makePeriod } from '@/features/spending/periodTestFixtures';

const visuals = { slot: () => 1 as const, label: (key: string | null | undefined) => (key ? key.charAt(0).toUpperCase() + key.slice(1) : ''), icon: () => null };

const monthly: SpendingMonthly = {
  currency: 'CAD',
  generatedAt: '2026-12-14T15:00:00.000Z',
  timezone: 'America/Toronto',
  months: ['2026-09', '2026-10', '2026-11', '2026-12'],
  averagedMonths: 3,
  totals: [300, 400, 500, 162.19],
  monthlyAverage: 400,
  categories: [{ category: 'dining', totals: [60, 0, 120, 84.2], counts: [2, 0, 3, 2], monthlyAverage: 60 }],
  customCategories: [],
};

function renderDetail(props: Partial<Parameters<typeof CategoryDetail>[0]> = {}) {
  const onMerchant = vi.fn();
  const onClear = vi.fn();
  render(
    <CategoryDetail
      category="dining"
      visuals={visuals}
      currency="CAD"
      total={84.2}
      periodSpend={162.19}
      periodLabel="Spent so far in December"
      transactions={makePeriod().transactions}
      merchants={null}
      monthly={monthly}
      merchantKey={null}
      onMerchant={onMerchant}
      onClear={onClear}
      {...props}
    />,
  );
  return { onMerchant, onClear };
}

describe('CategoryDetail', () => {
  afterEach(() => setAmountsHidden(false));

  it('shows the total, the usual month, the share and a bar per month with the average line', () => {
    renderDetail();
    expect(screen.getByTestId('category-total')).toHaveTextContent('$84');
    expect(screen.getByTestId('category-average')).toHaveTextContent('$60');
    expect(screen.getByText('average of 3 full months')).toBeInTheDocument();
    expect(screen.getByText('52%')).toBeInTheDocument();
    const months = within(screen.getByRole('list', { name: 'Dining by month' })).getAllByRole('listitem');
    expect(months).toHaveLength(4);
    expect(months[1]).toHaveTextContent('October 2026: $0');
    expect(months[3]).toHaveTextContent('December 2026: $84 so far');
    expect(screen.getByTestId('category-average-line')).toBeInTheDocument();
  });

  it('says what is inside from every purchase when the server sends it', () => {
    const row = (category: string, merchant: string, total: number) => ({ category, merchantKey: merchant.toUpperCase(), merchant, total, count: 1 });
    renderDetail({ transactions: [], merchants: [row('dining', 'Example Bistro', 900), row('bills', 'Example Power', 50)] });
    const inside = within(screen.getByRole('group', { name: 'Inside Dining' }));
    expect(inside.getByRole('button', { name: /Example Bistro/ })).toHaveTextContent('$900');
    expect(inside.queryByText('Example Power')).not.toBeInTheDocument();
  });

  it('lists what is inside the category and narrows to a merchant', () => {
    const { onMerchant, onClear } = renderDetail();
    const inside = screen.getByRole('group', { name: 'Inside Dining' });
    // Only this category's merchants, with what each came to.
    expect(within(inside).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(within(inside).getByRole('button', { name: /Example Cafe/ }));
    expect(onMerchant).toHaveBeenCalledWith('EXAMPLE CAFE', 'Example Cafe');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClear).toHaveBeenCalled();
  });

  it('keeps a long list of merchants behind "+N more"', () => {
    const base = makePeriod().transactions[0]!;
    const transactions = Array.from({ length: 9 }, (_, i) => ({
      ...base,
      id: `t${i}`,
      category: 'dining',
      merchant: `Sample Place ${i}`,
      merchantKey: `SAMPLE PLACE ${i}`,
      amount: 10 + i,
    }));
    renderDetail({ transactions });
    const inside = screen.getByRole('group', { name: 'Inside Dining' });
    expect(within(inside).getAllByRole('button', { pressed: false })).toHaveLength(5);
    fireEvent.click(within(inside).getByRole('button', { name: '+4 more' }));
    expect(within(inside).getAllByRole('button', { pressed: false })).toHaveLength(9);
  });

  it('leaves the months out when the server has none, and treats a category with no row as zero', () => {
    renderDetail({ monthly: null });
    expect(screen.queryByTestId('category-months')).not.toBeInTheDocument();
    expect(screen.getByTestId('category-average')).toHaveTextContent('–');
  });

  it('says so when no full month is on record', () => {
    renderDetail({ monthly: { ...monthly, averagedMonths: 0, monthlyAverage: null, categories: [] } });
    expect(screen.getByText('no full month on record yet')).toBeInTheDocument();
    expect(screen.getByTestId('category-average')).toHaveTextContent('–');
    expect(screen.queryByTestId('category-average-line')).not.toBeInTheDocument();
  });

  it('masks every amount when amounts are hidden', () => {
    setAmountsHidden(true);
    renderDetail();
    expect(screen.getByTestId('category-detail').textContent).not.toMatch(/\$\s?\d/);
  });
});
