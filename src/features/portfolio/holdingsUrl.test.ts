import { describe, expect, it } from 'vitest';
import { DEFAULT_SORT, NO_FILTERS } from '@/features/portfolio/holdingsModel';
import { readHoldingsUrl, writeHoldingsUrl } from '@/features/portfolio/holdingsUrl';

describe('holdings URL state', () => {
  it('reads the deep-link parameters', () => {
    const state = readHoldingsUrl(
      new URLSearchParams('sector=Technology&account=North%20Broker&currency=usd&type=ETF&q=bank&look=multi&group=sector&view=map&sort=gain-asc'),
    );
    expect(state).toEqual({
      filters: { q: 'bank', account: 'North Broker', sector: 'Technology', type: 'ETF', currency: 'usd', look: 'multi' },
      groupBy: 'sector',
      view: 'map',
      sort: { column: 'gain', direction: 'asc' },
    });
  });

  it('falls back to defaults for missing or unknown values', () => {
    const state = readHoldingsUrl(new URLSearchParams('look=nope&group=zodiac&view=3d&sort=upside-down&sector='));
    expect(state).toEqual({ filters: NO_FILTERS, groupBy: 'account', view: 'table', sort: DEFAULT_SORT });
  });

  it('writes only non-default values and keeps other parameters', () => {
    const next = writeHoldingsUrl(new URLSearchParams('scenario=plain&add=1&sector=Old&view=map'), {
      filters: { ...NO_FILTERS, q: 'ab', currency: 'USD' },
      groupBy: 'account',
      view: 'table',
      sort: DEFAULT_SORT,
    });
    expect(Object.fromEntries(next)).toEqual({ scenario: 'plain', add: '1', q: 'ab', currency: 'USD' });
  });

  it('round-trips a full state', () => {
    const state = readHoldingsUrl(new URLSearchParams('sector=Energy&group=currency&view=tiles&sort=symbol-asc'));
    expect(readHoldingsUrl(writeHoldingsUrl(new URLSearchParams(), state))).toEqual(state);
  });
});
