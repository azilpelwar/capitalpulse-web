import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { setAmountsHidden } from '@/design/amountVisibility';
import { AmountsAware } from '@/app/AmountsAware';
import { HoldingsWorkspace } from '@/features/portfolio/HoldingsWorkspace';
import { SAMPLE, makeHolding, testConvert } from '@/features/portfolio/holdingsTestData';
import type { Holding } from '@/types/portfolio';
import { HoldingsMap } from '@/features/portfolio/HoldingsMap';
import { buildRows } from '@/features/portfolio/holdingsModel';
import { createDataColorScale } from '@/design/dataColors';
import type { RowContext } from '@/features/portfolio/HoldingRowViews';
import { portfolioService } from '@/services/portfolio';
import { resetSparklinesCache } from '@/hooks/usePortfolioSparklines';
import type { SparklinesResponse } from '@/types/portfolio';

vi.mock('@/contexts/useCurrency', () => ({
  useCurrency: () => ({ displayCurrency: 'CAD', defaultCurrency: 'CAD', convertAmount: testConvert, isLoadingRates: false }),
}));
vi.mock('@/features/portfolio/useInstitutionLogos', () => ({ useInstitutionLogos: () => () => undefined }));
vi.mock('@/services/portfolio', () => ({ portfolioService: { getSparklines: vi.fn() } }));
const getSparklines = vi.mocked(portfolioService.getSparklines);
const dismiss = vi.fn();
vi.mock('@/hooks/useInsightPreferences', () => ({
  useInsightPreferences: () => ({ dismissed: [], muted: [], status: 'ready', error: null, dismiss, mute: vi.fn() }),
}));

function Where() {
  const location = useLocation();
  return <output data-testid="where">{location.search}</output>;
}

function renderWorkspace(path = '/portfolio', holdings: Holding[] | null = SAMPLE) {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AmountsAware>
        <HoldingsWorkspace holdings={holdings} isLoading={false} onEdit={onEdit} onDelete={onDelete} />
      </AmountsAware>
      <Where />
    </MemoryRouter>,
  );
  return { ...view, onEdit, onDelete };
}

function stubMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
}

beforeEach(() => {
  resetSparklinesCache();
  getSparklines.mockReset();
  // By default the server is an older one with no sparklines endpoint.
  getSparklines.mockRejectedValue(new Error('Not Found'));
});

afterEach(() => {
  setAmountsHidden(false);
  vi.unstubAllGlobals();
  dismiss.mockClear();
});

const openFilters = () => userEvent.click(screen.getByRole('button', { name: /^Filters/ }));
const groupBy = (value: string) => userEvent.selectOptions(screen.getByRole('combobox', { name: 'Group by' }), value);

describe('HoldingsWorkspace', () => {
  it('leads with the value shown and groups by account with subtotals', () => {
    renderWorkspace();
    expect(screen.getByTestId('holdings-value-shown')).toHaveTextContent('C$8,500');
    expect(screen.getByTestId('holdings-count')).toHaveTextContent('4 holdings');
    const group = screen.getByRole('region', { name: 'North Broker · TFSA' });
    expect(within(group).getByText('C$4,000', { selector: 'dd' })).toBeInTheDocument();
    expect(within(group).getByRole('table')).toBeInTheDocument();
    // One column header for every group, and the gain of an account on its own subtotal row.
    expect(screen.getAllByRole('button', { name: 'Holding' })).toHaveLength(1);
    expect(within(group).getByText(/^\+C\$/, { selector: 'dd span' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Gain by account' })).not.toBeInTheDocument();
    // The panel beside the list: a ring and rows that filter.
    const breakdown = screen.getByRole('region', { name: 'Breakdown' });
    expect(within(breakdown).getByTestId('breakdown-ring')).toBeInTheDocument();
    expect(within(breakdown).getByRole('radio', { name: 'Sector' })).toBeChecked();
  });

  it('applies filters from the URL and ignores unknown values', () => {
    renderWorkspace('/portfolio?sector=technology&account=Nowhere&type=unicorn');
    expect(screen.getByTestId('holdings-count')).toHaveTextContent('Showing 2 of 4 holdings');
    expect(within(screen.getByRole('group', { name: 'Filter by sector' })).getByRole('button', { name: /Technology/, pressed: true })).toBeInTheDocument();
    expect(screen.queryByTestId('holdings-no-match')).not.toBeInTheDocument();
  });

  it('supports ?q=, ?currency= and ?account= deep links', () => {
    renderWorkspace('/portfolio?q=index');
    expect(screen.getByTestId('holdings-count')).toHaveTextContent('Showing 1 of 4 holdings');
    expect(screen.getByRole('searchbox', { name: 'Search holdings' })).toHaveValue('index');
  });

  it('shows an institution-wide account link as its own removable chip', async () => {
    renderWorkspace('/portfolio?account=North%20Broker&currency=usd');
    expect(screen.getByTestId('holdings-count')).toHaveTextContent('Showing 1 of 4 holdings');
    await userEvent.click(screen.getByRole('button', { name: 'North Broker', pressed: true }));
    expect(screen.getByTestId('where')).toHaveTextContent('?currency=usd');
  });

  it('keeps the URL in sync when filters, grouping, view and sort change', async () => {
    renderWorkspace('/portfolio?scenario=x');
    // The chip rows sit behind "Filters".
    expect(screen.queryByRole('group', { name: 'Filter by sector' })).not.toBeInTheDocument();
    await openFilters();
    await userEvent.click(within(screen.getByRole('group', { name: 'Filter by sector' })).getByRole('button', { name: /Energy/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('?scenario=x&sector=Energy');
    await groupBy('sector');
    await userEvent.click(screen.getByRole('radio', { name: 'Tiles' }));
    expect(screen.getByTestId('where')).toHaveTextContent('?scenario=x&sector=Energy&group=sector&view=tiles');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search holdings' }), 'bb');
    expect(screen.getByTestId('where')).toHaveTextContent('q=bb');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByTestId('where')).toHaveTextContent('?scenario=x&group=sector&view=tiles');
    expect(screen.getByRole('searchbox', { name: 'Search holdings' })).toHaveValue('');
  });

  it('sorts from a column header', async () => {
    renderWorkspace('/portfolio?group=none');
    await userEvent.click(screen.getByRole('button', { name: 'Holding' }));
    expect(screen.getByTestId('where')).toHaveTextContent('sort=symbol-asc');
    const first = screen.getAllByRole('rowheader')[0];
    expect(first).toHaveTextContent('AAA');
    expect(screen.getAllByRole('columnheader', { name: 'Holding' })[0]).toHaveAttribute('aria-sort', 'ascending');
  });

  it('shows a no-match state that can be cleared', async () => {
    renderWorkspace('/portfolio?q=zzzz');
    expect(screen.getByTestId('holdings-no-match')).toBeInTheDocument();
    await userEvent.click(within(screen.getByTestId('holdings-no-match')).getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByTestId('holdings-count')).toHaveTextContent('4 holdings');
  });

  it('masks every amount when amounts are hidden, and unmasks again', async () => {
    const { container } = renderWorkspace();
    expect(container.textContent).toContain('C$8,500');
    act(() => setAmountsHidden(true));
    await screen.findAllByText(/C\$••••/);
    const hiddenText = container.textContent ?? '';
    expect(hiddenText).not.toMatch(/[$₹]\d/);
    expect(hiddenText).not.toContain('8,500');
    expect(hiddenText).toContain('%');
  });

  it('masks map tile labels and the selected holding', async () => {
    const rows = buildRows(SAMPLE, 'CAD', testConvert);
    const ctx = (): RowContext => ({
      currency: 'CAD',
      groupBy: 'none',
      showToday: true,
      showLine: false,
      linePeriod: '1 year',
      lineOf: () => ({ status: 'loading' }),
      sectorScale: createDataColorScale(['Technology', 'Energy']),
      onEdit: vi.fn(),
      onDelete: vi.fn(),
    });
    const { rerender } = render(<HoldingsMap rows={rows} ctx={ctx()} hasSectors width={600} />);
    await userEvent.click(screen.getByRole('button', { name: 'FND, C$2,500' }));
    expect(screen.getByRole('button', { name: 'Edit FND' })).toBeInTheDocument();
    setAmountsHidden(true);
    rerender(<HoldingsMap rows={rows} ctx={ctx()} hasSectors width={600} />);
    expect(screen.getByRole('button', { name: 'FND, C$••••' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/[$₹]\d/);
    await userEvent.click(screen.getByRole('radio', { name: 'Sector' }));
    expect(screen.getByRole('radio', { name: 'Sector' })).toBeChecked();
  });

  it('leaves sector and type controls out when the data has neither', () => {
    renderWorkspace('/portfolio?sector=Technology&group=sector', [
      makeHolding({ symbol: 'ONE', currency: 'USD' }),
      makeHolding({ symbol: 'TWO' }),
    ]);
    const options = within(screen.getByRole('combobox', { name: 'Group by' })).getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['Account', 'Currency', 'None']);
    expect(screen.queryByRole('group', { name: 'Filter by sector' })).not.toBeInTheDocument();
    expect(screen.getByTestId('holdings-count')).toHaveTextContent('2 holdings');
    // No sectors: the breakdown offers accounts and currencies only.
    expect(within(screen.getByRole('region', { name: 'Breakdown' })).queryByRole('radio', { name: 'Sector' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Group by' })).toHaveValue('account');
  });

  it('stacks rows instead of a table on a narrow screen, with edit and delete', async () => {
    stubMatchMedia(false);
    const { onEdit, onDelete } = renderWorkspace();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit BBB' }));
    expect(onEdit).toHaveBeenCalledWith(SAMPLE[1]);
    await userEvent.click(screen.getByRole('button', { name: 'Delete FND' }));
    expect(onDelete).toHaveBeenCalledWith('FND');
  });

  it('offers Delete only for a holding typed in by hand, never for one a connection keeps up to date', () => {
    stubMatchMedia(false);
    renderWorkspace('/portfolio', [
      makeHolding({ symbol: 'MAN', currency: 'CAD', totalInvested: 10, currentValue: 12, accountType: 'manual' }),
      makeHolding({ symbol: 'LINK', currency: 'CAD', totalInvested: 10, currentValue: 12, accountType: 'tfsa' }),
    ]);
    expect(screen.getByRole('button', { name: 'Delete MAN' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete LINK' })).not.toBeInTheDocument();
    // Notes and tags of a connected holding can still be edited.
    expect(screen.getByRole('button', { name: 'Edit LINK' })).toBeInTheDocument();
  });

  it('collapses and expands a group', async () => {
    renderWorkspace();
    const group = screen.getByRole('region', { name: 'Kite' });
    await userEvent.click(within(group).getAllByRole('button', { name: 'Hide Kite' })[0]!);
    expect(within(group).queryByRole('table')).not.toBeInTheDocument();
    await userEvent.click(within(group).getAllByRole('button', { name: 'Show Kite' })[0]!);
    expect(within(group).getByRole('table')).toBeInTheDocument();
  });

  it('lists insights, dismisses by stable id and applies an insight action', async () => {
    renderWorkspace();
    const insights = screen.getByRole('region', { name: 'What stands out' });
    expect(within(insights).getByText('You hold AAA in 2 accounts')).toBeInTheDocument();
    await userEvent.click(within(insights).getAllByRole('button', { name: 'Dismiss' })[0]!);
    expect(dismiss).toHaveBeenCalledWith('holdings_multi_account:AAA');
    await userEvent.click(within(insights).getByRole('button', { name: 'Show these' }));
    expect(screen.getByTestId('where')).toHaveTextContent('look=down10');
    expect(screen.getByTestId('holdings-count')).toHaveTextContent('Showing 1 of 4 holdings');
  });

  it('shows a loading state before holdings arrive and keeps URL filters', () => {
    renderWorkspace('/portfolio?sector=Technology', null);
    expect(screen.getByText('Loading holdings...')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('?sector=Technology');
  });

  describe('review fixes', () => {
    const many = (count: number, extra: (index: number) => Partial<Holding> = () => ({})): Holding[] =>
      Array.from({ length: count }, (_, index) =>
        makeHolding({
          symbol: `S${String(index + 1).padStart(3, '0')}`,
          currentValue: 10_000 - index * 10,
          institutionName: index < 40 ? 'Big Broker' : 'Small Broker',
          ...extra(index),
        }),
      );
    const range = () => screen.getByTestId('pagination-range');
    const firstRow = () => screen.getAllByRole('rowheader')[0];

    it('pages the list: 25 rows, a range line, and the page in the URL', async () => {
      renderWorkspace('/portfolio?group=none', many(60));
      expect(range()).toHaveTextContent('Showing 1 to 25 of 60');
      expect(screen.getAllByRole('rowheader')).toHaveLength(25);
      await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
      expect(range()).toHaveTextContent('Showing 26 to 50 of 60');
      expect(screen.getByTestId('where')).toHaveTextContent('?group=none&page=2');
      expect(firstRow()).toHaveTextContent('S026');
      await userEvent.click(screen.getByRole('button', { name: 'Page 3' }));
      expect(range()).toHaveTextContent('Showing 51 to 60 of 60');
      expect(screen.getAllByRole('rowheader')).toHaveLength(10);
    });

    it('reads ?page= and ?size=, jumps to a typed page and clamps a page that does not exist', async () => {
      renderWorkspace('/portfolio?group=none&page=99&size=50', many(120));
      expect(range()).toHaveTextContent('Showing 101 to 120 of 120');
      await userEvent.type(screen.getByRole('spinbutton', { name: 'Go to page' }), '2{Enter}');
      expect(range()).toHaveTextContent('Showing 51 to 100 of 120');
      expect(screen.getByTestId('where')).toHaveTextContent('?group=none&page=2&size=50');
      expect(screen.getAllByRole('rowheader')).toHaveLength(50);
    });

    it('keeps the first row in view when the page size changes', async () => {
      renderWorkspace('/portfolio?group=none&page=3', many(120));
      expect(firstRow()).toHaveTextContent('S051');
      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Holdings per page' }), '50');
      expect(screen.getByTestId('where')).toHaveTextContent('?group=none&page=2&size=50');
      expect(firstRow()).toHaveTextContent('S051');
    });

    it('goes back to page 1 when the search, a filter, the sort or the grouping changes, but not the view', async () => {
      const holdings = many(60, (index) => ({ currency: index % 2 ? 'USD' : 'CAD' }));
      renderWorkspace('/portfolio?group=none&page=2', holdings);
      await userEvent.click(screen.getByRole('radio', { name: 'Tiles' }));
      expect(screen.getByTestId('where')).toHaveTextContent('page=2');
      await userEvent.click(screen.getByRole('radio', { name: 'Table' }));
      expect(screen.getByTestId('where')).toHaveTextContent('page=2');

      await userEvent.selectOptions(screen.getByLabelText('Sort'), 'symbol-desc');
      expect(screen.getByTestId('where')).not.toHaveTextContent('page=');
      expect(firstRow()).toHaveTextContent('S060');

      await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
      await openFilters();
      await userEvent.click(within(screen.getByRole('group', { name: 'Filter by currency' })).getByRole('button', { name: /USD/ }));
      expect(screen.getByTestId('where')).not.toHaveTextContent('page=');
      expect(range()).toHaveTextContent('Showing 1 to 25 of 30');

      await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search holdings' }), 'S0');
      expect(screen.getByTestId('where')).not.toHaveTextContent('page=');

      await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
      await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
      await groupBy('currency');
      expect(screen.getByTestId('where')).not.toHaveTextContent('page=');
    });

    it('pages grouped rows as one list and keeps whole-group totals on a part of a group', async () => {
      renderWorkspace('/portfolio', many(60));
      const big = screen.getByRole('region', { name: 'Big Broker' });
      expect(within(big).getAllByRole('rowheader')).toHaveLength(25);
      expect(big).toHaveTextContent('40 holdings');
      expect(within(big).getByTestId('group-shown')).toHaveTextContent('rows 1 to 25 on this page');
      expect(screen.queryByRole('region', { name: 'Small Broker' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
      expect(within(screen.getByRole('region', { name: 'Big Broker' })).getAllByRole('rowheader')).toHaveLength(15);
      expect(within(screen.getByRole('region', { name: 'Small Broker' })).getAllByRole('rowheader')).toHaveLength(10);
      // The same total on both pages: it is the group's, not the page's.
      expect(screen.getByRole('region', { name: 'Big Broker' })).toHaveTextContent('40 holdings');
    });

    it('pages the tiles too, and never the map', async () => {
      renderWorkspace('/portfolio?view=tiles&group=none', many(60));
      expect(document.querySelectorAll('[data-holding]')).toHaveLength(25);
      expect(range()).toHaveTextContent('Showing 1 to 25 of 60');
      await userEvent.click(screen.getByRole('radio', { name: 'Map' }));
      expect(screen.queryByTestId('pagination')).not.toBeInTheDocument();
    });

    it('shows at most five chips in a group, with "+N more" and "Show less"', async () => {
      const holdings = many(12, (index) => ({ sector: `Sector ${String.fromCharCode(65 + index)}`, assetType: 'mutual_fund' }));
      renderWorkspace('/portfolio', holdings);
      await openFilters();
      const group = screen.getByRole('group', { name: 'Filter by sector' });
      const chips = () => within(group).getAllByRole('button', { pressed: false });
      expect(chips()).toHaveLength(5);
      await userEvent.click(within(group).getByRole('button', { name: 'Show 7 more sector filters' }));
      expect(chips()).toHaveLength(12);
      await userEvent.click(within(group).getByRole('button', { name: /Sector L/ }));
      await userEvent.click(within(group).getByRole('button', { name: 'Show fewer sector filters' }));
      // Collapsed again: five chips, and the selected one is among them.
      expect(within(group).getAllByRole('button', { name: /^Sector/ })).toHaveLength(5);
      expect(within(group).getByRole('button', { name: /Sector L/, pressed: true })).toBeInTheDocument();
      expect(within(group).getByRole('button', { name: 'Show 7 more sector filters' })).toHaveTextContent('+7 more');
    });

    it('keeps a chip selected by a link visible although it is beyond the first five', () => {
      const holdings = many(12, (index) => ({ sector: `Sector ${String.fromCharCode(65 + index)}` }));
      renderWorkspace('/portfolio?sector=Sector%20K', holdings);
      const group = screen.getByRole('group', { name: 'Filter by sector' });
      expect(within(group).getByRole('button', { name: /Sector K/, pressed: true })).toBeInTheDocument();
      expect(within(group).getAllByRole('button', { name: /^Sector/ })).toHaveLength(5);
    });

    it('prints type chips as labels, never raw keys', async () => {
      renderWorkspace('/portfolio', [
        makeHolding({ symbol: 'A', assetType: 'mutual_fund' }),
        makeHolding({ symbol: 'B', assetType: 'etf' }),
        makeHolding({ symbol: 'C', assetType: 'stock' }),
      ]);
      await openFilters();
      const group = screen.getByRole('group', { name: 'Filter by type' });
      expect(within(group).getByRole('button', { name: /Mutual Fund/ })).toBeInTheDocument();
      expect(within(group).getByRole('button', { name: /ETF/ })).toBeInTheDocument();
      expect(group).not.toHaveTextContent('mutual_fund');
      expect(group).not.toHaveTextContent(/\betf\b/);
    });

    const UNKNOWN = { costKnown: false, totalInvested: null, averagePurchasePrice: null, pnl: null } as unknown as Partial<Holding>;

    it('shows a fund by its name, with "Cost unknown" instead of a gain of zero', () => {
      renderWorkspace('/portfolio?group=none', [
        makeHolding({ symbol: 'AAA', totalInvested: 1000, currentValue: 1500, pnl: 500, costKnown: true }),
        makeHolding({
          symbol: 'MF:700100',
          displaySymbol: 'Amber Flexi Cap Fund',
          symbolIsSynthetic: true,
          name: 'Amber Flexi Cap Fund - Direct Plan - Growth Option',
          currentValue: 2500,
          ...UNKNOWN,
        }),
      ]);
      const row = screen.getByRole('row', { name: /Amber Flexi Cap Fund/ });
      expect(within(row).getByRole('rowheader')).toHaveTextContent('Amber Flexi Cap Fund - Direct Plan - Growth Option');
      expect(row).not.toHaveTextContent('MF:700100');
      expect(row).toHaveTextContent('Cost unknown');
      expect(row).not.toHaveTextContent('C$0');
      expect(row).not.toHaveTextContent('0.0%');
      expect(within(row).getByRole('button', { name: 'Edit Amber Flexi Cap Fund' })).toBeInTheDocument();
      expect(screen.getByTestId('holdings-biggest')).toHaveTextContent('Amber Flexi Cap Fund');
      expect(screen.getByTestId('holdings-biggest')).not.toHaveTextContent('MF:');

      // Totals: over the holding with a known cost only, and they say what was left out.
      expect(screen.getByRole('region', { name: 'Summary of the holdings shown' })).toHaveTextContent('+C$500');
      expect(screen.getByTestId('holdings-gain-note')).toHaveTextContent('+50.0% over cost · 1 holding left out: cost unknown');
    });

    it('deletes by the API symbol although the row shows the name', async () => {
      const { onDelete } = renderWorkspace('/portfolio', [
        makeHolding({ symbol: 'MF:700100', displaySymbol: 'Amber Flexi Cap Fund', symbolIsSynthetic: true }),
      ]);
      await userEvent.click(screen.getByRole('button', { name: 'Delete Amber Flexi Cap Fund' }));
      expect(onDelete).toHaveBeenCalledWith('MF:700100');
    });

    it('says "Cost unknown" for a whole group or summary when no cost is known', () => {
      renderWorkspace('/portfolio', [makeHolding({ symbol: 'AAA', currentValue: 900, ...UNKNOWN })]);
      expect(screen.getByRole('region', { name: 'Summary of the holdings shown' })).toHaveTextContent('Cost unknown');
      expect(screen.getByTestId('holdings-gain-note')).toHaveTextContent('No cost on record');
      const account = document.querySelector('[data-group] header') as HTMLElement;
      expect(within(account).getByText('Cost unknown')).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/\+?C\$0\b/);
    });

    it('offers "Account type" grouping when the API sends account types, and labels them', async () => {
      renderWorkspace('/portfolio', [
        makeHolding({ symbol: 'A', accountType: 'tfsa', institutionName: 'North Broker' }),
        makeHolding({ symbol: 'B', accountType: 'manual', broker: 'manual' }),
        makeHolding({ symbol: 'C', accountType: null, broker: undefined }),
      ]);
      expect(screen.getByRole('region', { name: 'Added by hand' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Other accounts' })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Manual' })).not.toBeInTheDocument();
      await groupBy('accountType');
      expect(screen.getByTestId('where')).toHaveTextContent('group=accountType');
      expect(screen.getByRole('region', { name: 'TFSA' })).toBeInTheDocument();
    });

    it('has no account type grouping on an older response', () => {
      renderWorkspace('/portfolio?group=accountType');
      expect(within(screen.getByRole('combobox', { name: 'Group by' })).queryByRole('option', { name: 'Account type' })).not.toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Group by' })).toHaveValue('account');
    });

    it('searches the institution and the account as well as the name', async () => {
      renderWorkspace();
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search holdings' }), 'south');
      expect(screen.getByTestId('holdings-count')).toHaveTextContent('Showing 1 of 4 holdings');
      await userEvent.clear(screen.getByRole('searchbox', { name: 'Search holdings' }));
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search holdings' }), 'rrsp');
      expect(screen.getByTestId('holdings-count')).toHaveTextContent('Showing 1 of 4 holdings');
    });

    const LINES: SparklinesResponse = {
      days: 30,
      series: {
        sec_up: { currency: 'CAD', points: [{ date: '2026-01-01', close: 100 }, { date: '2026-01-02', close: 104.2 }] },
        sec_down: { currency: 'CAD', points: [{ date: '2026-01-01', close: 100 }, { date: '2026-01-02', close: 91 }] },
      },
      unavailable: { sec_none: 'no_prices' },
    };
    const WITH_KEYS: Holding[] = [
      makeHolding({ symbol: 'UP', priceKey: 'sec_up', institutionName: 'One' }),
      makeHolding({ symbol: 'UP', priceKey: 'sec_up', institutionName: 'Two' }),
      makeHolding({ symbol: 'DOWN', priceKey: 'sec_down', institutionName: 'One' }),
      makeHolding({ symbol: 'WAIT', priceKey: 'sec_none', institutionName: 'One' }),
      makeHolding({ symbol: 'FUND', priceKey: null, institutionName: 'One' }),
    ];

    it('draws a price line per row from one request, and says why a row has none', async () => {
      getSparklines.mockResolvedValue(LINES);
      renderWorkspace('/portfolio?group=none', WITH_KEYS);
      // The same security in two accounts: two lines from the one series.
      expect(await screen.findAllByRole('img', { name: 'up 4.2% in 30 days' })).toHaveLength(2);
      expect(screen.getByRole('img', { name: 'down 9.0% in 30 days' })).toHaveAttribute('data-sparkline', 'down');
      expect(screen.getAllByRole('columnheader', { name: '30 days' })[0]).toBeInTheDocument();
      expect(within(screen.getByRole('row', { name: /WAIT/ })).getByTitle('Prices not available yet')).toHaveTextContent('–');
      expect(within(screen.getByRole('row', { name: /FUND/ })).getByTitle('No daily price history for this holding')).toHaveTextContent('–');
      expect(getSparklines).toHaveBeenCalledTimes(1);
    });

    it('draws the lines in the tiles and in the stacked rows of a phone', async () => {
      getSparklines.mockResolvedValue(LINES);
      stubMatchMedia(false);
      renderWorkspace('/portfolio?group=none', WITH_KEYS);
      expect(await screen.findAllByRole('img', { name: 'up 4.2% in 30 days' })).toHaveLength(2);
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.getAllByText('30 days')).toHaveLength(5);
      expect(getSparklines).toHaveBeenCalledTimes(1);
    });

    it('heads the column "1 year" for a one-year answer and says where a shorter history starts', async () => {
      const recent = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const old = new Date(Date.now() - 360 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      getSparklines.mockResolvedValue({
        days: 365,
        interval: 'week',
        series: {
          sec_up: { currency: 'CAD', points: [{ date: old, close: 100 }, { date: yesterday, close: 104.2 }] },
          sec_down: { currency: 'CAD', points: [{ date: recent, close: 100 }, { date: yesterday, close: 91 }] },
        },
        unavailable: {},
      });
      renderWorkspace('/portfolio?group=none', WITH_KEYS);
      expect(await screen.findAllByRole('img', { name: 'up 4.2% in 1 year' })).toHaveLength(2);
      expect(screen.getAllByRole('columnheader', { name: '1 year' })[0]).toBeInTheDocument();
      // A holding whose stored history starts inside the window is described by its own span.
      const short = screen.getByRole('img', { name: 'down 9.0% in 3 months' });
      expect(short.closest('[data-price-line="ready"]')).toHaveAttribute('title', expect.stringMatching(/^Price history starts /));
      expect(getSparklines).toHaveBeenCalledWith(365);
    });

    it('leaves the lines out entirely when the server has no sparklines endpoint', async () => {
      renderWorkspace('/portfolio?group=none', WITH_KEYS);
      await waitFor(() => expect(getSparklines).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.queryByRole('columnheader', { name: '30 days' })).not.toBeInTheDocument());
      expect(screen.queryByText('30 days')).not.toBeInTheDocument();
      expect(screen.getAllByRole('rowheader')).toHaveLength(5);
    });

    it('asks for no lines while there are no holdings', () => {
      renderWorkspace('/portfolio', []);
      expect(getSparklines).not.toHaveBeenCalled();
    });

    it('gives the number columns room for long quantities and prices', () => {
      renderWorkspace('/portfolio?group=none', [
        makeHolding({ symbol: 'UNITS', shares: 13780.723, averagePurchasePrice: 48.61, currentPrice: 128450.55, currency: 'INR' }),
        makeHolding({ symbol: 'ONE', shares: 1 }),
      ]);
      const row = screen.getByRole('row', { name: /UNITS/ });
      expect(row).toHaveTextContent('13,780.723');
      expect(row).toHaveTextContent('₹128,450.55');
      const columns = [...document.querySelectorAll('col')].map((col) => col.style.width);
      // Holding takes what is left; every other column has a width worked out from its content.
      expect(columns[0]).toBe('');
      const quantity = /calc\(([\d.]+)ch \+ (\d+)px\)/.exec(columns[1] ?? '');
      expect(Number(quantity?.[1])).toBeGreaterThanOrEqual(10);
      const price = /calc\(([\d.]+)ch/.exec(columns[2] ?? '');
      expect(Number(price?.[1])).toBeGreaterThanOrEqual(11);
    });
  });
});

describe('HoldingsWorkspace layout', () => {
  it('filters the list from a Breakdown row and follows the filter', async () => {
    renderWorkspace();
    const breakdown = screen.getByRole('region', { name: 'Breakdown' });
    await userEvent.click(within(breakdown).getByRole('radio', { name: 'Currency' }));
    await userEvent.click(within(breakdown).getByRole('button', { name: /USD/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('currency=USD');
    expect(within(breakdown).getByRole('button', { name: /USD/, pressed: true })).toBeInTheDocument();
    // The chip rows open on their own count once a filter is set.
    expect(screen.getByRole('button', { name: /^Filters · 1/ })).toBeInTheDocument();
    await userEvent.click(within(breakdown).getByRole('button', { name: /USD/, pressed: true }));
    expect(screen.getByTestId('where')).not.toHaveTextContent('currency=');
  });

  it('lists six breakdown rows and keeps the rest behind "+N more"', async () => {
    const holdings = Array.from({ length: 9 }, (_, index) =>
      makeHolding({ symbol: `S${index}`, sector: `Sector ${index}`, currentValue: 1000 - index }),
    );
    renderWorkspace('/portfolio', holdings);
    const breakdown = screen.getByRole('region', { name: 'Breakdown' });
    expect(within(breakdown).getAllByRole('button', { name: /^Sector \d/ })).toHaveLength(6);
    await userEvent.click(within(breakdown).getByRole('button', { name: '+3 more' }));
    expect(within(breakdown).getAllByRole('button', { name: /^Sector \d/ })).toHaveLength(9);
  });

  it('says when an account was last updated, when the API sends it', () => {
    renderWorkspace('/portfolio', [
      makeHolding({ symbol: 'NEW', institutionName: 'North Broker', lastUpdated: new Date(Date.now() - 2 * 3_600_000).toISOString() }),
      makeHolding({ symbol: 'OLD', institutionName: 'South Broker' }),
    ]);
    expect(screen.getByTestId('group-updated')).toHaveTextContent('updated 2 h ago');
    expect(screen.getAllByTestId('group-updated')).toHaveLength(1);
  });

  it('keeps the side panel folded on a phone until it is opened', async () => {
    renderWorkspace();
    const toggle = screen.getByRole('button', { name: 'Breakdown and what stands out' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });
});
