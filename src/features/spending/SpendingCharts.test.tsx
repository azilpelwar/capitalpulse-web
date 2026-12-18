import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CardBreakdown, CategoryBars, DailyBarChart } from '@/features/spending/SpendingCharts';
import { makeSummary } from '@/features/spending/testFixtures';

describe('CategoryBars', () => {
  it('renders one row per category, limited and labelled', () => {
    const summary = makeSummary();
    render(<CategoryBars items={summary.byCategory} currency="CAD" limit={3} />);
    const list = screen.getByRole('list', { name: 'Spending by category' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByTestId('category-row-groceries')).toHaveTextContent('Groceries');
    expect(screen.getByTestId('category-row-groceries')).toHaveTextContent('$500.00');
  });

  it('uses short labels and whole amounts in the kiosk variant', () => {
    const summary = makeSummary();
    render(<CategoryBars items={summary.byCategory} currency="CAD" variant="kiosk" />);
    expect(screen.getByTestId('category-row-subscriptions')).toHaveTextContent('Subs');
    expect(screen.getByTestId('category-row-other')).toHaveTextContent('$35');
  });

  it('shows an empty message', () => {
    render(<CategoryBars items={[]} currency="CAD" />);
    expect(screen.getByText(/No spending this month yet/)).toBeInTheDocument();
  });
});

describe('DailyBarChart', () => {
  it('draws one bar per day with an accessible label', () => {
    const summary = makeSummary();
    render(<DailyBarChart days={summary.daily} currency="CAD" />);
    expect(screen.getAllByTestId('daily-bar')).toHaveLength(30);
    expect(screen.getByRole('img')).toHaveAccessibleName(/last 30 days/);
  });

  it('handles no data', () => {
    render(<DailyBarChart days={[]} currency="CAD" />);
    expect(screen.getByText(/No daily data yet/)).toBeInTheDocument();
  });
});

describe('CardBreakdown', () => {
  it('lists cards with last 4 digits', () => {
    const summary = makeSummary();
    render(<CardBreakdown cards={summary.byCard} currency="CAD" />);
    expect(screen.getByText('••0000')).toBeInTheDocument();
    expect(screen.getByText('$334.56')).toBeInTheDocument();
  });
});
