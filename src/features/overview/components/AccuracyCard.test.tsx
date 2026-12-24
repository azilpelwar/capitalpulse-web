import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { setAmountsHidden } from '@/design/amountVisibility';
import { AccuracyCard } from '@/features/overview/components/AccuracyCard';
import type { AccuracyChecks, AccuracyIssue } from '@/types/analytics';

const issue = (over: Partial<AccuracyIssue>): AccuracyIssue => ({
  code: 'counted_twice',
  severity: 'high',
  title: 'Same position from two sources',
  detail: 'One position counted twice.',
  count: 1,
  amount: 2500,
  currency: 'CAD',
  items: [],
  ...over,
});
const checks = (issues: AccuracyIssue[], notChecked: string[] = []): AccuracyChecks => ({
  status: issues.some((i) => i.severity !== 'info') ? 'attention' : 'ok',
  issues,
  notChecked,
});

afterEach(() => setAmountsHidden(false));

describe('AccuracyCard', () => {
  it('draws nothing when every check passed, or when the server sends no checks', () => {
    const { container, rerender } = render(<AccuracyCard accuracy={checks([])} currency="CAD" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<AccuracyCard accuracy={undefined} currency="CAD" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists what did not hold up, with the amount and the holdings affected', () => {
    render(
      <AccuracyCard
        currency="CAD"
        accuracy={checks([
          issue({
            count: 3,
            items: [{ label: 'INFY', source: 'Kite and CAS', detail: '10 units in each', amount: 15000, currency: 'INR' }],
          }),
        ])}
      />,
    );
    const card = screen.getByRole('region', { name: 'Figures to check' });
    expect(within(card).getByText('Same position from two sources')).toBeInTheDocument();
    expect(within(card).getByText('C$2,500')).toBeInTheDocument();
    expect(within(card).getByText(/Kite and CAS · 10 units in each · ₹15,000/)).toBeInTheDocument();
    expect(within(card).getByText('and 2 more')).toBeInTheDocument();
  });

  it('writes the two amounts of a mismatch from numbers, so hiding amounts masks them', () => {
    const accuracy = checks([
      issue({
        code: 'account_total',
        title: 'Account totals that do not match',
        items: [{ label: 'Broker RRSP', reported: 600, counted: 100, amount: 500, currency: 'CAD' }],
      }),
    ]);
    const { rerender } = render(<AccuracyCard accuracy={accuracy} currency="CAD" />);
    expect(screen.getByText(/institution reports C\$600, the app adds up to C\$100/)).toBeInTheDocument();

    setAmountsHidden(true);
    rerender(<AccuracyCard accuracy={accuracy} currency="CAD" />);
    expect(screen.queryByText(/C\$600/)).not.toBeInTheDocument();
    expect(screen.queryByText('C$2,500')).not.toBeInTheDocument();
  });

  it('keeps what is only left out under its own heading, apart from what is wrong', () => {
    const leftOut = issue({ code: 'no_balance', severity: 'info', title: 'Accounts not in net worth', amount: null, currency: null });
    const { rerender } = render(<AccuracyCard accuracy={checks([leftOut])} currency="CAD" />);
    expect(screen.getByRole('region', { name: 'What these figures leave out' })).toBeInTheDocument();
    expect(screen.queryByText('Figures to check')).not.toBeInTheDocument();

    rerender(<AccuracyCard accuracy={checks([issue({}), leftOut])} currency="CAD" />);
    expect(screen.getByRole('region', { name: 'Figures to check' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'What these figures leave out' })).toBeInTheDocument();
  });

  it('says so when a currency had to be left out of the totals for lack of a rate', () => {
    render(<AccuracyCard accuracy={checks([])} unconverted={['AED', 'SGD']} currency="CAD" />);
    expect(screen.getByText('Amounts left out of the totals')).toBeInTheDocument();
    expect(screen.getByText(/no exchange rate to CAD for AED, SGD/)).toBeInTheDocument();
  });

  it('says when a check could not run instead of looking clean', () => {
    render(<AccuracyCard accuracy={checks([], ['account_total'])} currency="CAD" />);
    expect(screen.getByRole('status')).toHaveTextContent('1 check could not run this time');
  });
});
