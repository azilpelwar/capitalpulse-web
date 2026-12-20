import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import SummaryStatsCards from '@/features/overview/components/SummaryStatsCards';
import type { Allocation, Performance } from '@/types/analytics';

// 1 USD = 1.25 CAD, so 125 CAD = 100 USD.
const convertAmount = (amount: number, from: string, to: string) => {
  if (from === to) return amount;
  if (from === 'CAD' && to === 'USD') return amount / 1.25;
  if (from === 'USD' && to === 'CAD') return amount * 1.25;
  return amount;
};

vi.mock('@/contexts/useCurrency', () => ({
  useCurrency: () => ({ displayCurrency: 'USD', convertAmount, ratesAsOf: null }),
}));

const performance: Performance = {
  byCurrency: [{ currency: 'USD', value: 1000, invested: 800, pnl: 200, dayChange: 0 }],
};

describe('SummaryStatsCards', () => {
  it('shows Net Worth with investments and cash once a bank balance is linked', () => {
    const allocation: Allocation = {
      byCurrency: [{ currency: 'USD', value: 1000 }],
      cash: {
        accounts: [
          { id: 'a', institution: 'Wealthsimple', accountType: 'checking', currency: 'CAD', balance: 125 },
          { id: 'b', institution: 'Wealthsimple', accountType: 'checking', currency: 'USD', balance: 50 },
        ],
        byCurrency: [
          { currency: 'CAD', value: 125, accountsCount: 1 },
          { currency: 'USD', value: 50, accountsCount: 1 },
        ],
      },
    };
    render(
      <SummaryStatsCards
        summary={{ holdingsCount: 1, totalValue: 1000 }}
        allocation={allocation}
        performance={performance}
        currency="USD"
      />,
    );
    expect(screen.getByText('Net Worth')).toBeInTheDocument();
    expect(screen.getByText('$1,150.00')).toBeInTheDocument();
    expect(screen.getByText('Investments $1,000.00 · Cash $150.00')).toBeInTheDocument();
    // P&L and return stay investments-only.
    expect(screen.getByText('On $800.00 invested')).toBeInTheDocument();
  });

  it('keeps Total Value when no cash account is linked', () => {
    render(
      <SummaryStatsCards
        summary={{ holdingsCount: 1, totalValue: 1000 }}
        allocation={{ byCurrency: [{ currency: 'USD', value: 1000 }] }}
        performance={performance}
        currency="USD"
      />,
    );
    expect(screen.getByText('Total Value')).toBeInTheDocument();
    expect(screen.queryByText('Net Worth')).not.toBeInTheDocument();
  });
});
