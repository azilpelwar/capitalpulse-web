import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setAmountsHidden } from '@/design/amountVisibility';
import AllocationCard from '@/features/overview/components/AllocationCard';
import HoldingsCard from '@/features/overview/components/HoldingsCard';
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
vi.mock('@/design/charts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/design/charts')>()),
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
    expect(within(netWorth).getByRole('link', { name: '3 holdings' })).toHaveAttribute('href', '/portfolio');
    expect(netWorth).toHaveTextContent('3 holdings · 1 currency · 2 brokers');
    // Gain and return stay investments-only.
    expect(within(screen.getByRole('group', { name: 'Total gain' })).getByText('+$200')).toBeInTheDocument();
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
    expect(screen.getByText('+25.0% on $800 invested')).toBeInTheDocument();
  });

  it('keeps today and the total gain in the same card, with the chart beside them, and no tiles', () => {
    inRouter(
      <OverviewSummary
        summary={{ holdingsCount: 3 }}
        allocation={withCash}
        performance={performance}
        positions={positions}
        currency="USD"
        chart={<div data-testid="chart" />}
      />,
    );
    const card = screen.getByRole('region', { name: 'Net worth' });
    expect(within(within(card).getByRole('group', { name: 'Today' })).getByText('+$10.00')).toBeInTheDocument();
    expect(within(card).getByTestId('chart')).toBeInTheDocument();
    // One region: the Holdings and Largest holding tiles are gone.
    expect(screen.getAllByRole('region')).toHaveLength(1);
    expect(screen.queryByText(/Largest holding/)).not.toBeInTheDocument();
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
    // Five holdings are four securities (AAA is in two accounts); NOC has no cost on record.
    expect(screen.getByRole('region', { name: 'Net worth' })).toHaveTextContent(
      '5 holdings · 4 securities · 1 currency · 2 brokers · 1 with cost unknown',
    );
    // The gain never reads as covering the holding whose cost is unknown.
    expect(screen.getByRole('group', { name: 'Total gain' })).toHaveTextContent('invested · 4 of 5 holdings');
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
    {
      dimension: 'currency',
      rows: [
        { key: 'USD', label: 'USD', value: 7500, percent: 75, gain: 500, gainPercent: 7.1 },
        { key: 'CAD', label: 'CAD', value: 2500, percent: 25, gain: null, gainPercent: null },
      ],
    },
    { dimension: 'sector', rows: [{ key: 'Made Up Sector', label: 'Made Up Sector', value: 9000, percent: 90 }, { key: 'Unclassified', label: 'Unclassified', value: 1000, percent: 10 }] },
  ];

  it('lists the picked split in one table with value, share and gain, beside a ring', () => {
    render(<AllocationCard splits={splits} currency="USD" includesCash />);
    expect(screen.getByRole('radio', { name: 'Currency' })).toBeChecked();
    expect(screen.getByTestId('allocation-ring')).toBeInTheDocument();
    const usd = screen.getByRole('row', { name: /USD/ });
    expect(within(usd).getByText('$7,500')).toBeInTheDocument();
    expect(within(usd).getByText('75.0%')).toBeInTheDocument();
    expect(within(usd).getByText('+$500')).toBeInTheDocument();
    // A row with no holding behind it (cash) has no gain, not a gain of zero.
    expect(within(screen.getByRole('row', { name: /CAD/ })).getByText('—')).toBeInTheDocument();
    expect(screen.getByText(/Cash balances are included/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Sector' }));
    expect(screen.getByRole('row', { name: /Made Up Sector/ })).toHaveTextContent('$9,000');
    expect(screen.queryByRole('row', { name: /USD/ })).not.toBeInTheDocument();
    // No gains on these rows: no Gain column, and cash is not part of a sector view.
    expect(screen.queryByRole('columnheader', { name: 'Gain' })).not.toBeInTheDocument();
    expect(screen.getByText(/Cash balances are not part of this view/)).toBeInTheDocument();
  });

  it('lists the five largest rows and keeps the rest behind "+N more", each with its own data colour', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ key: `g${i}`, label: `Group ${i}`, value: 100 - i, percent: 10 }));
    const { container } = render(<AllocationCard splits={[{ dimension: 'institution', rows }]} currency="USD" />);
    // One split only: no switch.
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    const slots = () => [...container.querySelectorAll('tbody [data-slot]')].map((node) => node.getAttribute('data-slot'));
    expect(slots()).toEqual(['1', '2', '3', '4', '5']);

    const more = screen.getByRole('button', { name: '+5 more' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(more);
    // The ninth onwards has no colour of its own.
    expect(slots()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', 'other', 'other']);
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(slots()).toHaveLength(5);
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
    expect(screen.getByRole('row', { name: /USD/ })).toHaveTextContent('$••••');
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

describe('HoldingsCard', () => {
  const closes = (first: number, last: number) => Array.from({ length: 30 }, (_, index) => (index === 29 ? last : first));
  const lineOf = (key: string | null | undefined) =>
    key ? ({ status: 'ready', closes: closes(100, 120), currency: 'USD', days: 365, period: '1 year' } as const) : ({ status: 'none', reason: 'no_history' } as const);
  const priced = positions.map((position, index) => ({ ...position, priceKey: index === 0 ? 'k0' : null }));

  it('shows one view at a time: movers, the largest, or the map', () => {
    inRouter(<HoldingsCard positions={positions} currency="USD" holdingsCount={7} />);
    const card = screen.getByRole('region', { name: 'Holdings' });
    expect(within(card).getByRole('radio', { name: 'Movers' })).toBeChecked();
    expect(within(card).getByText('Gaining')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'See all 7 holdings' })).toHaveAttribute('href', '/portfolio');

    fireEvent.click(within(card).getByRole('radio', { name: 'Largest' }));
    expect(within(card).queryByText('Gaining')).not.toBeInTheDocument();
    expect(within(card).queryByRole('radiogroup', { name: 'Period' })).not.toBeInTheDocument();
    expect(within(card).getAllByRole('listitem').length).toBeLessThanOrEqual(6);

    fireEvent.click(within(card).getByRole('radio', { name: 'Map' }));
    expect(within(card).getByTestId('map-legend')).toBeInTheDocument();
    expect(within(card).getByRole('radiogroup', { name: 'Period' })).toBeInTheDocument();
  });

  it('offers one month only when a price line reaches a month back, and ranks by it', () => {
    const { unmount } = inRouter(<HoldingsCard positions={positions} currency="USD" />);
    expect(screen.queryByRole('radio', { name: '1 month' })).not.toBeInTheDocument();
    unmount();

    inRouter(<HoldingsCard positions={priced} currency="USD" lineOf={lineOf} />);
    fireEvent.click(screen.getByRole('radio', { name: '1 month' }));
    // Up 20% in the month on today's value: one sixth of it.
    const first = priced[0];
    expect(screen.getByText(/over the last month/)).toBeInTheDocument();
    expect(screen.getByText('▲ 20.0%')).toBeInTheDocument();
    expect(first && screen.getByRole('link', { name: new RegExp(first.symbol) })).toBeInTheDocument();
    expect(screen.getByText('Nothing is down.')).toBeInTheDocument();
  });

  it('renders nothing without holdings and masks amounts when hidden', () => {
    const { container, rerender } = inRouter(<HoldingsCard positions={[]} currency="USD" />);
    expect(container).toBeEmptyDOMElement();
    setAmountsHidden(true);
    rerender(
      <MemoryRouter>
        <HoldingsCard positions={positions} currency="USD" />
      </MemoryRouter>,
    );
    expect(container.textContent).not.toMatch(/\$\d/);
  });
});
