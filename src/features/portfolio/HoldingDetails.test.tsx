import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { setAmountsHidden } from '@/design/amountVisibility';
import { AmountsAware } from '@/app/AmountsAware';
import { HoldingsWorkspace } from '@/features/portfolio/HoldingsWorkspace';
import { makeHolding, testConvert } from '@/features/portfolio/holdingsTestData';
import { portfolioService } from '@/services/portfolio';
import { resetSparklinesCache } from '@/hooks/usePortfolioSparklines';
import { AskAiActionsContext, AskAiContext, type AskAiSession, type AskAiSidePanel } from '@/features/chat/session/askAi';
import type { Holding } from '@/types/portfolio';

vi.mock('@/contexts/useCurrency', () => ({
  useCurrency: () => ({ displayCurrency: 'CAD', defaultCurrency: 'CAD', convertAmount: testConvert, isLoadingRates: false }),
}));
vi.mock('@/features/portfolio/useInstitutionLogos', () => ({ useInstitutionLogos: () => () => undefined }));
vi.mock('@/services/portfolio', () => ({ portfolioService: { getSparklines: vi.fn() } }));
vi.mock('@/hooks/useInsightPreferences', () => ({
  useInsightPreferences: () => ({ dismissed: [], muted: [], status: 'ready', error: null, dismiss: vi.fn(), mute: vi.fn() }),
}));
const getSparklines = vi.mocked(portfolioService.getSparklines);

// Lightweight Charts draws on a canvas, which the test DOM does not have: a stand-in shows what the chart was given.
interface ChartProps {
  data: { time: string; value: number }[];
  priceLine?: { value: number; inScale?: boolean } | null;
  publicValues?: boolean;
  ariaLabel?: string;
  onHover?: (point: { time: string; value: number } | null) => void;
}
vi.mock('@/design/charts/TimeSeriesChart', () => ({
  TimeSeriesChart: ({ data, priceLine, publicValues, ariaLabel, onHover }: ChartProps) => (
    <div
      role="img"
      aria-label={ariaLabel}
      data-testid="price-chart"
      data-points={data.map((point) => `${point.time}:${point.value}`).join(' ')}
      data-cost-line={priceLine ? String(priceLine.value) : undefined}
      data-public={String(Boolean(publicValues))}
    >
      <button type="button" onClick={() => onHover?.(data[1] ?? null)}>
        hover second point
      </button>
    </div>
  ),
}));

/** Invented holdings: one stock in two accounts with two sites, one fund with no page, one stock with no cost. */
const LINKS = [
  { id: 'first', label: 'First Quotes', url: 'https://first.example/q?s=AAA' },
  { id: 'second', label: 'Second Charts', url: 'https://second.example/AAA/' },
];
const HOLDINGS: Holding[] = [
  makeHolding({ symbol: 'AAA', shares: 10, totalInvested: 1000, currentValue: 1500, currentPrice: 150, institutionName: 'North Broker', accountName: 'TFSA', securityKey: 'sec_1', priceKey: 'sec_1', quoteLinks: LINKS, dayChange: 15 }),
  makeHolding({ symbol: 'AAA', shares: 30, totalInvested: 6000, currentValue: 4500, currentPrice: 150, institutionName: 'South Broker', securityKey: 'sec_1', priceKey: 'sec_1', quoteLinks: LINKS }),
  makeHolding({ symbol: 'MF:1', displaySymbol: 'Index Fund', companyName: 'Index Fund', symbolIsSynthetic: true, currency: 'INR', totalInvested: 80000, currentValue: 160000, broker: 'cas', securityKey: 'sym_mf', quoteLinks: [], statementDate: '2026-09-30', unconfirmed: true }),
  makeHolding({ symbol: 'CCC', shares: 4, currentValue: 800, currentPrice: 200, costKnown: false, institutionName: 'South Broker', securityKey: 'sec_3' }),
];

function stubMatchMedia(matches: boolean) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
}

function renderPage(session?: Partial<AskAiSession>) {
  const onEdit = vi.fn();
  const actions = {
    openDrawer: session?.openDrawer ?? vi.fn(),
    closeDrawer: session?.closeDrawer ?? vi.fn(),
    setPageItems: session?.setPageItems ?? vi.fn(),
    setSidePanel: session?.setSidePanel ?? vi.fn(),
  };
  const page = (
    <MemoryRouter initialEntries={['/portfolio?group=none']}>
      <AmountsAware>
        <HoldingsWorkspace holdings={HOLDINGS} isLoading={false} onEdit={onEdit} onDelete={vi.fn()} />
      </AmountsAware>
    </MemoryRouter>
  );
  const view = render(
    session ? (
      <AskAiActionsContext.Provider value={actions}>
        <AskAiContext.Provider value={{ open: false, sidePanel: null, ...actions, ...session } as AskAiSession}>{page}</AskAiContext.Provider>
      </AskAiActionsContext.Provider>
    ) : (
      page
    ),
  );
  return { ...view, onEdit, actions };
}

/** The headline button of a holding in the list. */
const open = (title: string) => {
  const button = [...document.querySelectorAll<HTMLElement>('button[data-open-details]')].find((node) => node.textContent === title);
  if (!button) throw new Error(`no holding titled ${title}`);
  return userEvent.click(button);
};
const panel = () => screen.getByTestId('holding-details');

beforeEach(() => {
  stubMatchMedia(true);
  resetSparklinesCache();
  getSparklines.mockReset();
  getSparklines.mockResolvedValue({
    days: 365,
    interval: 'week',
    series: { sec_1: { currency: 'CAD', points: [{ date: '2025-12-26', close: 120 }, { date: '2026-06-26', close: 180 }, { date: '2026-12-18', close: 150 }] } },
    unavailable: {},
  });
});
afterEach(() => {
  setAmountsHidden(false);
  vi.unstubAllGlobals();
});

describe('holding details', () => {
  it('opens from a row and adds the holding up across its accounts', async () => {
    renderPage();
    expect(screen.queryByTestId('holding-details')).not.toBeInTheDocument();
    await open('AAA');
    const details = within(panel());
    expect(panel()).toHaveAccessibleName('AAA details');
    expect(details.getByText('C$150.00')).toBeInTheDocument();
    expect(details.getByText('C$6,000')).toBeInTheDocument();
    expect(details.getByText('40')).toBeInTheDocument();
    // 7,000 paid for 40 shares, 1,000 down.
    expect(details.getByText('C$175.00')).toBeInTheDocument();
    expect(details.getByText('-C$1,000 (-14.3%)')).toBeInTheDocument();
    expect(details.getByRole('heading', { name: 'Held in 2 accounts' })).toBeInTheDocument();
    expect(details.getByRole('rowheader', { name: 'North Broker · TFSA' })).toBeInTheDocument();
    // Both rows of the holding are marked in the list.
    expect(document.querySelectorAll('tr[data-open]')).toHaveLength(2);
  });

  it('opens when the row itself is clicked, but not from the controls inside it', async () => {
    const { onEdit } = renderPage();
    await userEvent.click(screen.getAllByRole('button', { name: 'Edit AAA' })[0] as HTMLElement);
    expect(onEdit).toHaveBeenCalled();
    expect(screen.queryByTestId('holding-details')).not.toBeInTheDocument();
    const row = document.querySelector('tr[data-holding-row="CCC"]') as HTMLElement;
    await userEvent.click(within(row).getByText('4'));
    expect(panel()).toHaveAccessibleName('CCC details');
  });

  it('links to whichever sites the server sent, main one first, in a new tab', async () => {
    renderPage();
    await open('AAA');
    const links = within(panel()).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(LINKS.map((link) => link.url));
    expect(links[0]).toHaveTextContent('First Quotes');
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  it('says so when there is no public page, and shows no link', async () => {
    renderPage();
    await open('Index Fund');
    expect(within(panel()).queryByRole('link')).not.toBeInTheDocument();
    expect(within(panel()).getByText('No public page to link to for this holding.')).toBeInTheDocument();
    // One account: no table of accounts.
    expect(within(panel()).queryByRole('table')).not.toBeInTheDocument();
  });

  it('says which statement a holding comes from, and when a newer one leaves it out', async () => {
    renderPage();
    await open('Index Fund');
    expect(within(panel()).getByTestId('statement-note')).toHaveTextContent(
      'Last listed on your statement of Sep 30, 2026. A newer statement leaves it out, and nothing on record shows a sale, so it is still counted.',
    );
    // The list marks it too, so it is seen without opening anything.
    expect(screen.getAllByTestId('unconfirmed-holding')[0]).toHaveTextContent('Not in your newest statement');
    await open('CCC');
    expect(within(panel()).queryByTestId('statement-note')).not.toBeInTheDocument();
  });

  it('never makes up a cost: it offers to add what was paid', async () => {
    const { onEdit } = renderPage();
    await open('CCC');
    const details = within(panel());
    expect(details.getByText('Not known')).toBeInTheDocument();
    expect(details.getByText('Not on record')).toBeInTheDocument();
    await userEvent.click(details.getByRole('button', { name: 'Add what you paid' }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ symbol: 'CCC' }));
  });

  it('draws the stored prices with the average cost line, and reads a day on hover', async () => {
    renderPage();
    await open('AAA');
    const chart = await within(panel()).findByTestId('price-chart');
    expect(chart).toHaveAccessibleName(/^Price up 25.0% in/);
    expect(chart).toHaveAttribute('data-points', '2025-12-26:120 2026-06-26:180 2026-12-18:150');
    // The price is public: its axis stays readable while amounts are hidden.
    expect(chart).toHaveAttribute('data-public', 'true');
    expect(chart).toHaveAttribute('data-cost-line', '175');
    expect(panel().querySelector('[data-cost-legend]')).toHaveTextContent('Your average cost C$175.00');

    await userEvent.click(within(chart).getByRole('button', { name: 'hover second point' }));
    expect(panel().querySelector('[data-details-hover]')).toHaveTextContent('Jun 26, 2026');
    expect(within(panel()).getByText('C$180.00')).toBeInTheDocument();
  });

  it('hides the cost with amounts, and keeps the public price', async () => {
    renderPage();
    await open('AAA');
    await within(panel()).findByTestId('price-chart');
    setAmountsHidden(true);
    await waitFor(() => expect(within(panel()).getByTestId('price-chart')).not.toHaveAttribute('data-cost-line'));
    expect(panel().querySelector('[data-cost-legend]')).not.toBeInTheDocument();
    const details = within(panel());
    // The price is public and stays; value, cost and share counts are the user's own.
    expect(details.getByText('C$150.00')).toBeInTheDocument();
    expect(details.queryByText('C$6,000')).not.toBeInTheDocument();
    expect(details.queryByText('C$175.00')).not.toBeInTheDocument();
    expect(details.queryByText('40')).not.toBeInTheDocument();
    expect(details.getByText(/-14\.3%/)).toBeInTheDocument();
  });

  it('closes with the button and with Escape', async () => {
    renderPage();
    await open('AAA');
    await userEvent.click(within(panel()).getByRole('button', { name: 'Close details' }));
    expect(screen.queryByTestId('holding-details')).not.toBeInTheDocument();
    await open('AAA');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByTestId('holding-details')).not.toBeInTheDocument();
  });

  it('takes the place of Ask AI and hands it a question that is not sent', async () => {
    const openDrawer = vi.fn();
    const closeDrawer = vi.fn();
    const setSidePanel = vi.fn();
    const setPageItems = vi.fn();
    renderPage({ openDrawer, closeDrawer, setSidePanel, setPageItems });
    await open('AAA');
    // One panel beside the page: Ask AI closes, and the shell is told what is there.
    expect(closeDrawer).toHaveBeenCalled();
    const registered = setSidePanel.mock.calls.map((call) => call[0] as AskAiSidePanel | null).filter(Boolean).pop();
    expect(registered?.label).toBe('AAA details');
    // Ask AI is told which holding is open: its name only.
    expect(setPageItems.mock.calls.pop()?.[1]).toEqual(expect.arrayContaining([{ label: 'Holding', value: 'AAA' }]));
    await userEvent.click(within(panel()).getByRole('button', { name: 'Ask AI about AAA' }));
    expect(openDrawer).toHaveBeenCalledWith('What should I know about my AAA (AAA Corp) position?');
    // The drawer's close button closes the details too.
    registered?.dismiss();
    await waitFor(() => expect(screen.queryByTestId('holding-details')).not.toBeInTheDocument());
  });

  it('waits under Ask AI while the drawer is open', async () => {
    const view = renderPage({ open: true });
    await open('AAA');
    expect(screen.queryByTestId('holding-details')).not.toBeInTheDocument();
    view.unmount();
  });
});
