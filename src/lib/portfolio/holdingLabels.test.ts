import { describe, expect, it } from 'vitest';
import { holdingHeadline, holdingPlace, holdingTitle, isSyntheticSymbol } from '@/lib/portfolio/holdingLabels';

describe('holding headline', () => {
  it('uses the displaySymbol the API sends, with the name as the second line', () => {
    expect(
      holdingHeadline({
        symbol: 'MF:100001',
        displaySymbol: 'Example Flexi Cap Fund',
        symbolIsSynthetic: true,
        name: 'Example Flexi Cap Fund - Direct Growth',
      }),
    ).toEqual({ title: 'Example Flexi Cap Fund', subtitle: 'Example Flexi Cap Fund - Direct Growth' });
  });

  it('keeps a ticker as the headline', () => {
    expect(holdingHeadline({ symbol: 'NORTHB', companyName: 'Northbank Corp' })).toEqual({
      title: 'NORTHB',
      subtitle: 'Northbank Corp',
    });
    expect(holdingHeadline({ symbol: 'EXAMPLECO.NS', name: null })).toEqual({ title: 'EXAMPLECO.NS', subtitle: null });
  });

  it('on an older response, works the headline out from the shape of the symbol', () => {
    // Any `<SCHEME>:<code>` and any bare ISIN is an internal code, whatever the scheme.
    expect(isSyntheticSymbol({ symbol: 'MF:100001' })).toBe(true);
    expect(isSyntheticSymbol({ symbol: 'NEWSCHEME:ab-12' })).toBe(true);
    expect(isSyntheticSymbol({ symbol: 'XX000A1B2C34' })).toBe(true);
    expect(isSyntheticSymbol({ symbol: 'BRK.B' })).toBe(false);
    expect(isSyntheticSymbol({ symbol: 'ABCDEFGHIJKL' })).toBe(false);
    // The API's word wins over the shape.
    expect(isSyntheticSymbol({ symbol: 'MF:100001', symbolIsSynthetic: false })).toBe(false);

    expect(holdingTitle({ symbol: 'MF:100001', companyName: 'Example Flexi Cap Fund - Direct Growth' })).toBe(
      'Example Flexi Cap Fund',
    );
    expect(holdingTitle({ symbol: 'MF:100002', companyName: 'An Exceptionally Long Scheme Name That Goes On' })).toBe(
      'An Exceptionally Long Scheme…',
    );
    // No name anywhere: the code without its prefix, never the prefix.
    expect(holdingTitle({ symbol: 'MF:100001' })).toBe('100001');
    expect(holdingTitle({ symbol: 'XX000A1B2C34' })).toBe('XX000A1B2C34');
  });

  it('has no second line that only repeats the headline', () => {
    expect(holdingHeadline({ symbol: 'ABC', name: 'ABC' }).subtitle).toBeNull();
    expect(holdingHeadline({ symbol: 'MF:1', displaySymbol: 'Small Fund', name: 'small fund' }).subtitle).toBeNull();
  });
});

describe('where a holding sits', () => {
  it('prefers the institution, then the broker', () => {
    expect(holdingPlace({ institutionName: 'mutual Funds', broker: 'cas', accountType: null })).toBe('Mutual Funds');
    expect(holdingPlace({ broker: 'cdsl', accountType: null })).toBe('CDSL');
  });

  it('says "Added by hand" only of a holding typed in by hand', () => {
    expect(holdingPlace({ broker: 'manual', accountType: 'manual' })).toBe('Added by hand');
    expect(holdingPlace({ accountType: 'manual' })).toBe('Added by hand');
    // Nothing on record is not "manual".
    expect(holdingPlace({ accountType: null })).toBe('Other accounts');
    expect(holdingPlace({})).toBe('Other accounts');
    expect(holdingPlace({ broker: '', accountType: 'demat' })).toBe('DEMAT');
    expect(holdingPlace({ accountType: 'mutual_fund_folio' })).toBe('Mutual Fund Folio');
    // A newer server that says the account type is something else is believed over the broker key.
    expect(holdingPlace({ broker: 'manual', accountType: null })).toBe('Other accounts');
    // An older server sends no account type: its broker key `manual` is the only sign of a hand entry.
    expect(holdingPlace({ broker: 'manual' })).toBe('Added by hand');
  });
});
