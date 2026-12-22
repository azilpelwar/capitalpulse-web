import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AmountsAware } from '@/app/AmountsAware';
import { HoldingsWorkspace } from '@/features/portfolio/HoldingsWorkspace';
import { SectorPicker } from '@/features/portfolio/SectorPicker';
import { makeHolding, testConvert } from '@/features/portfolio/holdingsTestData';
import type { Holding } from '@/types/portfolio';

vi.mock('@/contexts/useCurrency', () => ({
  useCurrency: () => ({ displayCurrency: 'CAD', defaultCurrency: 'CAD', convertAmount: testConvert, isLoadingRates: false }),
}));
vi.mock('@/features/portfolio/useInstitutionLogos', () => ({ useInstitutionLogos: () => () => undefined }));
vi.mock('@/hooks/useInsightPreferences', () => ({
  useInsightPreferences: () => ({ dismissed: [], muted: [], status: 'ready', error: null, dismiss: vi.fn(), mute: vi.fn() }),
}));

describe('SectorPicker', () => {
  it('saves the picked sector', async () => {
    const onChange = vi.fn().mockResolvedValue(undefined);
    render(<SectorPicker symbol="SMALL.NS" choice={null} onChange={onChange} />);
    await userEvent.selectOptions(screen.getByLabelText('Set sector for SMALL.NS'), 'Industrials');
    expect(onChange).toHaveBeenCalledWith('SMALL.NS', 'Industrials');
  });

  it('changes or clears a sector the user set before', async () => {
    const onChange = vi.fn().mockResolvedValue(undefined);
    render(<SectorPicker symbol="SMALL.NS" choice="Energy" onChange={onChange} />);
    const select = screen.getByLabelText('Sector of SMALL.NS (set by you)');
    expect(select).toHaveValue('Energy');
    await userEvent.selectOptions(select, 'Clear (Unclassified)');
    expect(onChange).toHaveBeenCalledWith('SMALL.NS', null);
  });

  it('is offered only for holdings without a list sector, or with one the user set', () => {
    const holdings: Holding[] = [
      makeHolding({ symbol: 'LISTED', currency: 'CAD', totalInvested: 100, currentValue: 100, sector: 'Energy' }),
      makeHolding({ symbol: 'NOSECTOR', currency: 'CAD', totalInvested: 100, currentValue: 100, sector: null }),
      makeHolding({ symbol: 'PICKED', currency: 'CAD', totalInvested: 100, currentValue: 100, sector: 'Utilities', sectorChoice: 'Utilities' }),
    ];
    render(
      <MemoryRouter>
        <AmountsAware>
          <HoldingsWorkspace holdings={holdings} isLoading={false} onEdit={vi.fn()} onDelete={vi.fn()} onSetSector={vi.fn()} />
        </AmountsAware>
      </MemoryRouter>,
    );
    expect(screen.queryAllByRole('combobox', { name: /LISTED/ })).toHaveLength(0);
    expect(screen.getAllByLabelText('Set sector for NOSECTOR').length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText('Sector of PICKED (set by you)').length).toBeGreaterThan(0);
  });
});
