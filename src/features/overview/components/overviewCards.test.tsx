import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setAmountsHidden } from '@/design/amountVisibility';
import AllocationCard from '@/features/overview/components/AllocationCard';
import GainBreakdown from '@/features/overview/components/GainBreakdown';
import HoldingsMap from '@/features/overview/components/HoldingsMap';
import LargestHoldings from '@/features/overview/components/LargestHoldings';
import MoversCard from '@/features/overview/components/MoversCard';
import OverviewSummary from '@/features/overview/components/OverviewSummary';
import { buildLots, buildPositions, type OverviewHolding, type Split } from '@/features/overview/overviewModel';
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

// The real Treemap lays out in pixels (no layout in jsdom); print what it is given.
vi.mock('@/design/charts', () => ({
  Treemap: ({ items }: { items: { id: string; label: string; sublabel?: string; tooltip?: ReactNode; tone?: { kind: string } }[] }) => (
    <ul data-testid="treemap">
      {items.map((item) => (
        <li key={item.id} data-tone={item.tone?.kind}>
          {item.label} | {item.sublabel} | {item.tooltip}
        </li>
      ))}
    </ul>
  ),
}));

const holding = (partial: Partial<OverviewHolding> & { symbol: string }): OverviewHolding => ({
  shares: 1,
  averagePurchasePrice: 1,
  currency: 'USD',
  totalInvested: 1000,
  currentValue: 1000,
  ...partial,
});

const HOLDINGS: OverviewHolding[] = [
  holding({ symbol: 'AAA', companyName: 'Triple A', currentValue: 6000, totalInvested: 4000, pnl: 2000, dayChange: 120, institutionName: 'First Broker' }),
  holding({ symbol: 'BBB', companyName: 'Double B', currentValue: 3000, totalInvested: 3500, pnl: -500, dayChange: -90, institutionName: 'Second Broker' }),
  holding({ symbol: 'CCC', currentValue: 1000, totalInvested: 1000, pnl: 0 }),
];
const positions = buildPositions(HOLDINGS, 'USD', convertAmount);

const inRouter = (ui: ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

afterEach(() => setAmountsHidden(false));

describe('OverviewSummary', () => {
  const performance: Performance = {
    byCurrency: [{ currency: 'USD', value: 1000, invested: 800, pnl: 200, dayChange: 10 }],
  };
  const withCash: Allocation = {
    byCurrency: [{ currency: 'USD', value: 1000 }],
    cash: {
      accounts: [
        { id: 'a', institution: 'Some Bank', accountType: 'checking', currency: 'CAD', balance: 125 },
        { id: 'b', institution: 'Some Bank', accountType: 'checking', currency: 'USD', balance: 50 },
      ],
      byCurrency: [
        { currency: 'CAD', value: 125, accountsCount: 1 },
        { currency: 'USD', value: 50, accountsCount: 1 },
      ],
    },
  };

  it('shows net worth with investments and cash once a bank balance is linked', () => {
    inRouter(
      <OverviewSummary
        summary={{ holdingsCount: 3, totalValue: 1000, currenciesCount: 1, brokersCount: 2 }}
        allocation={withCash}
        performance={performance}
        positions={positions}
        currency="USD"
      />,
    );
    const netWorth = screen.getByRole('region', { name: 'Net worth' });
    expect(within(netWorth).getByTestId('overview-headline')).toHaveTextContent('$1,150');
    expect(within(netWorth).getByText('$1,000')).toBeInTheDocument();
    expect(within(netWorth).getByText('$150')).toBeInTheDocument();
    expect(within(netWorth).getByText('3 holdings · 1 currency · 2 brokers')).toBeInTheDocument();
    // Gain and return stay investments-only.
    expect(within(screen.getByRole('region', { name: 'Total gain' })).getByText('+$200')).toBeInTheDocument();
    expect(screen.getByText('+25.0% on $800 invested')).toBeInTheDocument();
  });

  it('calls it total value, with no cash split, when no cash account is linked', () => {
    inRouter(
      <OverviewSummary
        summary={{ holdingsCount: 1, totalValue: 1000 }}
        allocation={{ byCurrency: [{ currency: 'USD', value: 1000 }] }}
        performance={performance}
        positions={[]}
        currency="USD"
      />,
    );
    expect(screen.getByRole('region', { name: 'Total value' })).toBeInTheDocument();
    expect(screen.queryByText('Cash')).not.toBeInTheDocument();
    // Without holdings detail the fourth tile is the return.
    expect(within(screen.getByRole('region', { name: 'Return' })).getByText('+25.00%')).toBeInTheDocument();
  });

  it('fills the tiles from the holdings: best and worst today, above and below cost, largest holding', () => {
    inRouter(
      <OverviewSummary summary={{ holdingsCount: 3 }} allocation={withCash} performance={performance} positions={positions} currency="USD" />,
    );
    expect(within(screen.getByRole('region', { name: 'Today' })).getByText('+$10.00')).toBeInTheDocument();
    expect(screen.getByText('Best: AAA +2.0% · Worst: BBB −2.9%')).toBeInTheDocument();
    expect(screen.getByText('1 above cost · 1 below')).toBeInTheDocument();
    const largest = screen.getByRole('region', { name: 'Largest holding' });
    expect(within(largest).getByRole('link', { name: /AAA/ })).toHaveAttribute('href', '/portfolio?q=AAA');
    expect(within(largest).getByText('60.0% of investments · top 3: 100.0%')).toBeInTheDocument();
  });

  it('counts holdings per account and securities merged, the way the Holdings page does', () => {
    // AAA again in another account, 12% below cost there; and a holding with no cost.
    const all: OverviewHolding[] = [
      ...HOLDINGS,
      holding({ symbol: 'AAA', currentValue: 880, totalInvested: 1000, pnl: -120, institutionName: 'Second Broker' }),
      holding({ symbol: 'NOC', currentValue: 120, costKnown: false, totalInvested: null, pnl: null }),
    ];
    inRouter(
      <OverviewSummary
        // The analytics count is ignored once the holdings themselves are here.
        summary={{ holdingsCount: 99, currenciesCount: 1, brokersCount: 2 }}
        allocation={withCash}
        performance={performance}
        positions={buildPositions(all, 'USD', convertAmount)}
        lots={buildLots(all, 'USD', convertAmount)}
        currency="USD"
      />,
    );
    const tile = screen.getByRole('region', { name: 'Holdings' });
    expect(within(tile).getByText('5')).toBeInTheDocument();
    // Four securities; AAA's second lot is below cost on its own; NOC is neither above nor below.
    expect(within(tile).getByText('4 securities · 1 above cost · 2 below · 1 cost unknown')).toBeInTheDocument();
    expect(screen.getByText('5 holdings · 1 currency · 2 brokers')).toBeInTheDocument();
    // AAA is 6880 of 11000, merged.
    expect(screen.getByText('62.5% of investments · top 4: 100.0%')).toBeInTheDocument();
  });

  it('masks every amount when amounts are hidden', () => {
    setAmountsHidden(true);
    const { container } = inRouter(
      <OverviewSummary summary={{ holdingsCount: 3 }} allocation={withCash} performance={performance} positions={positions} currency="USD" />,
    );
    expect(container.textContent).not.toMatch(/\$\d/);
    expect(screen.getByTestId('overview-headline')).toHaveTextContent('$••••');
    expect(screen.getByText('+25.0% on $•••• invested')).toBeInTheDocument();
  });
});

describe('AllocationCard', () => {
  const splits: Split[] = [
    { dimension: 'currency', rows: [{ key: 'USD', label: 'USD', value: 7500, percent: 75 }, { key: 'CAD', label: 'CAD', value: 2500, percent: 25 }] },
    { dimension: 'sector', rows: [{ key: 'Made Up Sector', label: 'Made Up Sector', value: 9000, percent: 90 }, { key: 'Unclassified', label: 'Unclassified', value: 1000, percent: 10 }] },
  ];

  it('lists the picked split with value and share, and switches dimension', () => {
    render(<AllocationCard splits={splits} currency="USD" includesCash />);
    expect(screen.getByRole('radio', { name: 'Currency' })).toBeChecked();
    expect(screen.getByText('$7,500')).toBeInTheDocument();
    expect(screen.getByText('75.0%')).toBeInTheDocument();
    expect(screen.getByText(/Cash balances are included/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Sector' }));
    expect(screen.getByText('Made Up Sector')).toBeInTheDocument();
    expect(screen.getByText('$9,000')).toBeInTheDocument();
    expect(screen.queryByText('USD')).not.toBeInTheDocument();
  });

  it('gives each row its own data colour and folds the ninth onwards into Other', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ key: `g${i}`, label: `Group ${i}`, value: 100 - i, percent: 10 }));
    const { container } = render(<AllocationCard splits={[{ dimension: 'institution', rows }]} currency="USD" />);
    // One split only: no switch.
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    const markers = [...container.querySelectorAll('li [data-slot]')].map((node) => node.getAttribute('data-slot'));
    expect(markers).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', 'other']);
    expect(screen.getByText('Other')).toBeInTheDocument();
    expect(screen.getByText(/Other is 2 smaller groups/)).toBeInTheDocument();
  });

  it('explains a row whose label needs it', () => {
    const rows = [
      { key: 'other', label: 'Other accounts', value: 700, percent: 70, note: 'Other accounts are holdings whose account type is not on record.' },
      { key: 'tfsa', label: 'TFSA', value: 300, percent: 30 },
    ];
    render(<AllocationCard splits={[{ dimension: 'account', rows }]} currency="USD" />);
    expect(screen.getByText('Other accounts')).toHaveAttribute('title', rows[0]?.note);
    expect(screen.getByText(/account type is not on record/)).toBeInTheDocument();
  });

  it('renders nothing without a split, and masks amounts when hidden', () => {
    const { container, rerender } = render(<AllocationCard splits={[]} currency="USD" />);
    expect(container).toBeEmptyDOMElement();
    setAmountsHidden(true);
    rerender(<AllocationCard splits={splits} currency="USD" />);
    expect(container.textContent).not.toMatch(/\$\d/);
    expect(screen.getAllByText('$••••')).toHaveLength(2);
    expect(screen.getByText('75.0%')).toBeInTheDocument();
  });
});

describe('HoldingsMap', () => {
  it('gives the treemap one tile per holding with share and move, coloured by the move', () => {
    inRouter(<HoldingsMap positions={positions} currency="USD" />);
    const tiles = within(screen.getByTestId('treemap')).getAllByRole('listitem');
    expect(tiles[0]).toHaveTextContent('AAA | 60.0% · +2.0% | Triple A$6,000 · +$120 today');
    expect(tiles[0]).toHaveAttribute('data-tone', 'change');
    // No move on record: neutral tile, share only.
    expect(tiles[2]).toHaveTextContent('CCC | 10.0% |');
    expect(tiles[2]).toHaveAttribute('data-tone', 'neutral');
  });

  it('switches the colour to the move since bought', () => {
    inRouter(<HoldingsMap positions={positions} currency="USD" />);
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }));
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('AAA | 60.0% · +50.0% | Triple A$6,000 · +$2,000 since bought');
    expect(screen.getByTestId('map-legend')).toHaveTextContent('−30%');
  });

  it('summarises what the boxes leave out in a line under the map, never as a box', () => {
    inRouter(<HoldingsMap positions={positions} currency="USD" maxTiles={1} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText(/more$/)).not.toBeInTheDocument();
    expect(screen.getByTestId('map-summary')).toHaveTextContent(
      'The 1 largest of 3 securities are drawn. The other 2 are 40.0% of your investments ($4,000).',
    );
    expect(screen.getByRole('link', { name: 'See all 3 holdings' })).toHaveAttribute('href', '/portfolio');
  });

  it('says how many holdings the securities stand for when one is held in several accounts', () => {
    const merged = buildPositions(
      [...HOLDINGS, holding({ symbol: 'AAA', currentValue: 2000, totalInvested: 1000, institutionName: 'Second Broker' })],
      'USD',
      convertAmount,
    );
    inRouter(<HoldingsMap positions={merged} currency="USD" holdingsCount={4} />);
    expect(screen.getByTestId('map-summary')).toHaveTextContent(
      'All 3 securities are drawn. They are held as 4 holdings across your accounts.',
    );
    expect(screen.getByRole('link', { name: 'See all 4 holdings' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('In 2 accounts');
  });

  it('says cost unknown instead of a gain of zero', () => {
    const unknown = buildPositions(
      [holding({ symbol: 'NOC', currentValue: 500, costKnown: false, totalInvested: null, pnl: null, dayChange: 5 })],
      'USD',
      convertAmount,
    );
    inRouter(<HoldingsMap positions={unknown} currency="USD" />);
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }));
    const tile = screen.getAllByRole('listitem')[0];
    expect(tile).toHaveTextContent('NOC | 100.0% | $500 · Cost unknown');
    expect(tile).toHaveAttribute('data-tone', 'neutral');
  });

  it('masks tooltip amounts when hidden and says so when there is nothing to map', () => {
    setAmountsHidden(true);
    const { container, rerender } = inRouter(<HoldingsMap positions={positions} currency="USD" />);
    expect(container.textContent).not.toMatch(/\$\d/);
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('$•••• · +$•••• today');
    rerender(<MemoryRouter><HoldingsMap positions={[]} currency="USD" /></MemoryRouter>);
    expect(screen.getByRole('status')).toHaveTextContent('No holdings to map yet.');
  });
});

describe('MoversCard', () => {
  it('lists today’s gains and losses with a link to each holding', () => {
    inRouter(<MoversCard positions={positions} currency="USD" />);
    expect(screen.getByRole('radio', { name: 'Today' })).toBeChecked();
    const gain = screen.getByRole('link', { name: /AAA/ });
    expect(gain).toHaveAttribute('href', '/portfolio?q=AAA');
    expect(gain).toHaveTextContent('Triple A · First Broker');
    expect(gain).toHaveTextContent('+$120');
    expect(screen.getByRole('link', { name: /BBB/ })).toHaveTextContent('−$90.00');
  });

  it('switches to gains since bought, and masks amounts when hidden', () => {
    const { container } = inRouter(<MoversCard positions={positions} currency="USD" />);
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }));
    expect(screen.getByRole('link', { name: /AAA/ })).toHaveTextContent('+$2,000');
    expect(screen.getByRole('link', { name: /AAA/ })).toHaveTextContent('▲ 50.0%');
    setAmountsHidden(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Today' }));
    expect(container.textContent).not.toMatch(/\$\d/);
    expect(screen.getByRole('link', { name: /AAA/ })).toHaveTextContent('+$••••');
  });

  it('has no period switch without day data and says when nothing moved', () => {
    const flat = buildPositions([holding({ symbol: 'CCC' })], 'USD', convertAmount);
    inRouter(<MoversCard positions={flat} currency="USD" />);
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Nothing has moved yet.');
  });
});

describe('LargestHoldings', () => {
  it('lists the largest holdings with value, share and a link to all of them', () => {
    inRouter(<LargestHoldings positions={positions} currency="USD" holdingsCount={38} limit={2} />);
    expect(screen.getByRole('link', { name: 'All 38 holdings' })).toHaveAttribute('href', '/portfolio');
    const first = screen.getByRole('link', { name: /AAA/ });
    expect(first).toHaveTextContent('$6,000');
    expect(first).toHaveTextContent('60.0% · USD');
    expect(screen.queryByRole('link', { name: /CCC/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Bar colour is the currency/)).toBeInTheDocument();
  });

  it('colours by sector once holdings carry one, and masks amounts when hidden', () => {
    setAmountsHidden(true);
    const withSector = buildPositions(
      HOLDINGS.map((h, i) => ({ ...h, sector: i === 0 ? 'Made Up Sector' : null })),
      'USD',
      convertAmount,
    );
    const { container } = inRouter(<LargestHoldings positions={withSector} currency="USD" />);
    expect(screen.getByRole('link', { name: /AAA/ })).toHaveTextContent('60.0% · Made Up Sector');
    expect(screen.getByRole('link', { name: /BBB/ })).toHaveTextContent('30.0% · Unclassified');
    expect(screen.getByText(/Bar colour is the sector/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\$\d/);
  });
});

describe('GainBreakdown', () => {
  const byCurrency = [
    { key: 'USD', label: 'USD', gain: 1500, invested: 8500, returnPercent: 17.6, holdingsCount: 3 },
    { key: 'CAD', label: 'CAD', gain: -250, invested: 1000, returnPercent: -25, holdingsCount: 1 },
  ];
  const byAccount = [{ key: 'First Broker', label: 'First Broker', gain: 2000, invested: 4000, returnPercent: 50, holdingsCount: 1 }];

  it('shows gain and return per currency, and per institution on request', () => {
    render(<GainBreakdown byCurrency={byCurrency} byAccount={byAccount} currency="USD" />);
    expect(screen.getByText('+$1,500')).toBeInTheDocument();
    expect(screen.getByText('+17.6% on $8,500')).toBeInTheDocument();
    expect(screen.getByText('−$250')).toHaveClass('text-cp-loss');
    fireEvent.click(screen.getByRole('radio', { name: 'Institution' }));
    expect(screen.getByText('First Broker')).toBeInTheDocument();
    expect(screen.getByText('+50.0% on $4,000')).toBeInTheDocument();
  });

  it('shows the institution logo from the catalog lookup, and the initial without one', () => {
    const rows = [
      ...byAccount,
      { key: 'No Logo Broker', label: 'No Logo Broker', gain: 10, invested: 100, returnPercent: 10, holdingsCount: 1 },
    ];
    const logoFor = (name: string) => (name === 'First Broker' ? 'https://logos.example/first.png' : undefined);
    const { container } = render(<GainBreakdown byCurrency={[]} byAccount={rows} currency="USD" logoFor={logoFor} />);
    const logos = [...container.querySelectorAll('[data-logo]')];
    expect(logos.map((node) => node.getAttribute('data-logo'))).toEqual(['image', 'initial']);
    expect(logos[0]?.querySelector('img')).toHaveAttribute('src', 'https://logos.example/first.png');
    expect(logos[1]).toHaveTextContent('N');
  });

  it('leaves holdings with no cost out of the gain and says so', () => {
    const rows = [
      { key: 'A', label: 'Some Broker', gain: 20, invested: 100, returnPercent: 20, holdingsCount: 2, unknownCostCount: 1 },
      { key: 'B', label: 'Import Only', gain: 0, invested: 0, returnPercent: null, holdingsCount: 2, unknownCostCount: 2 },
    ];
    render(<GainBreakdown byCurrency={[]} byAccount={rows} currency="USD" />);
    expect(screen.getByText('+20.0% on $100')).toBeInTheDocument();
    expect(screen.getByText('Cost unknown')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument();
    expect(screen.getByText('3 holdings have no cost on record and are left out of the gain.')).toBeInTheDocument();
  });

  it('renders nothing without data, has no switch with one grouping, and masks amounts when hidden', () => {
    const { container, rerender } = render(<GainBreakdown byCurrency={[]} byAccount={[]} currency="USD" />);
    expect(container).toBeEmptyDOMElement();
    setAmountsHidden(true);
    rerender(<GainBreakdown byCurrency={byCurrency} byAccount={[]} currency="USD" />);
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\$\d/);
    expect(screen.getByText('+17.6% on $••••')).toBeInTheDocument();
  });
});
