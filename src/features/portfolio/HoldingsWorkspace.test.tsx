import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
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

vi.mock('@/contexts/useCurrency', () => ({
  useCurrency: () => ({ displayCurrency: 'CAD', defaultCurrency: 'CAD', convertAmount: testConvert, isLoadingRates: false }),
}));
vi.mock('@/features/portfolio/useInstitutionLogos', () => ({ useInstitutionLogos: () => () => undefined }));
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

afterEach(() => {
  setAmountsHidden(false);
  vi.unstubAllGlobals();
  dismiss.mockClear();
});

describe('HoldingsWorkspace', () => {
  it('leads with the value shown and groups by account with subtotals', () => {
    renderWorkspace();
    expect(screen.getByTestId('holdings-value-shown')).toHaveTextContent('C$8,500');
    expect(screen.getByTestId('holdings-count')).toHaveTextContent('4 holdings');
    const group = screen.getByRole('region', { name: 'North Broker · TFSA' });
    expect(within(group).getByText('C$4,000', { selector: 'dd' })).toBeInTheDocument();
    expect(within(group).getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Gain by account' })).toHaveTextContent('+C$3,000');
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
    await userEvent.click(within(screen.getByRole('group', { name: 'Filter by sector' })).getByRole('button', { name: /Energy/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('?scenario=x&sector=Energy');
    await userEvent.click(screen.getByRole('radio', { name: 'Sector' }));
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
    expect(screen.getByRole('columnheader', { name: 'Holding' })).toHaveAttribute('aria-sort', 'ascending');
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
    expect(screen.queryByRole('radio', { name: 'Sector' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Type' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Filter by sector' })).not.toBeInTheDocument();
    expect(screen.getByTestId('holdings-count')).toHaveTextContent('2 holdings');
    expect(screen.getByRole('region', { name: /Currency mix/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Account' })).toBeChecked();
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
});
