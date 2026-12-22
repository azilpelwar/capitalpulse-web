import { describe, expect, it } from 'vitest';
import {
  buildPortfolioInsightFacts,
  idPart,
  INSIGHT_RULES,
  type PortfolioInsightFact,
  type PortfolioInsightInput,
} from '@/features/overview/portfolioInsights';
import type { Position } from '@/features/overview/overviewModel';

let seq = 0;
function position(partial: Partial<Position> & { value: number }): Position {
  seq += 1;
  const symbol = partial.symbol ?? `S${seq}`;
  const currency = partial.currency ?? 'CAD';
  return {
    id: `${symbol}|${currency}`,
    symbol,
    name: null,
    logoUrl: null,
    currency,
    invested: partial.value,
    pnl: 0,
    pnlPercent: 0,
    dayChange: null,
    dayChangePercent: null,
    share: 0,
    accounts: [],
    sector: null,
    ...partial,
  };
}

/** Fill in shares and sort, like buildPositions does. */
function book(positions: Position[]): Position[] {
  const total = positions.reduce((sum, p) => sum + p.value, 0);
  return positions.map((p) => ({ ...p, share: (p.value / total) * 100 })).sort((a, b) => b.value - a.value);
}

function facts(positions: Position[], extra: Partial<PortfolioInsightInput> = {}): PortfolioInsightFact[] {
  return buildPortfolioInsightFacts({ positions: book(positions), displayCurrency: 'CAD', today: '2026-12-21', ...extra });
}

const kinds = (list: PortfolioInsightFact[]) => list.map((fact) => fact.kind);
const even = (count: number, value = 100) => Array.from({ length: count }, () => position({ value }));

describe('buildPortfolioInsightFacts', () => {
  it('says nothing about a spread-out portfolio, an empty one or a single holding', () => {
    expect(facts(even(20))).toEqual([]);
    expect(facts([])).toEqual([]);
    expect(facts([position({ value: 100 })])).toEqual([]);
  });

  it('flags one holding at or above the threshold, with a banded id', () => {
    const [fact] = facts([position({ symbol: 'BIG', value: 220 }), ...even(13, 60)]);
    expect(fact).toMatchObject({ kind: 'holding_concentration', symbol: 'BIG', topCount: 5 });
    expect(fact && 'share' in fact ? fact.share : 0).toBeCloseTo(22, 5);
    expect(fact?.id).toBe('holding_concentration:BIG_CAD:20');
  });

  it('keeps the id while the share stays in its band and changes it when the share moves on', () => {
    const id = (value: number) => facts([position({ symbol: 'BIG', value }), ...even(10, 78)])[0]?.id;
    // 21% and 24% share: same band. 31%: next band.
    expect(id(207)).toBe(id(246));
    expect(id(350)).not.toBe(id(207));
  });

  it('flags the top five together when no single holding is large', () => {
    const list = facts([...even(5, 120), ...even(8, 50)]);
    expect(kinds(list)).toEqual(['top_concentration']);
    expect(list[0]).toMatchObject({ topCount: 5, id: 'top_concentration:5:60' });
  });

  it('does not call a small, evenly spread portfolio "concentrated in the top five"', () => {
    const list = facts(even(8, 100));
    expect(kinds(list)).not.toContain('top_concentration');
    // 12.5% each is below the single-holding threshold too.
    expect(kinds(list)).not.toContain('holding_concentration');
  });

  it('flags a sector and the unclassified share, only when sectors are known at all', () => {
    const withSectors = facts([
      position({ value: 100, sector: 'Any Sector Name' }),
      position({ value: 100, sector: 'Any Sector Name' }),
      position({ value: 100, sector: 'Another' }),
      position({ value: 100 }),
      ...even(6, 100).map((p) => ({ ...p, sector: 'Third' })),
    ]);
    expect(withSectors.find((f) => f.kind === 'sector_concentration')).toMatchObject({
      sector: 'Third',
      holdingsCount: 6,
      id: 'sector_concentration:Third:60',
    });
    expect(withSectors.find((f) => f.kind === 'sector_unclassified')).toMatchObject({ count: 1, id: 'sector_unclassified:10' });

    const none = facts(even(10));
    expect(kinds(none)).not.toContain('sector_concentration');
    expect(kinds(none)).not.toContain('sector_unclassified');
  });

  it('does not flag a sector when it is the only one named', () => {
    const list = facts(even(10).map((p) => ({ ...p, sector: 'Only' })));
    expect(kinds(list)).not.toContain('sector_concentration');
  });

  it('flags money held in a currency other than the display currency', () => {
    const positions = [...even(6, 100).map((p) => ({ ...p, currency: 'XYZ' })), ...even(6, 100)];
    const fact = facts(positions).find((f) => f.kind === 'currency_exposure');
    expect(fact).toMatchObject({ currency: 'XYZ', value: 600, onePercentMove: 6, displayCurrency: 'CAD', id: 'currency_exposure:XYZ:50' });
    // The same money seen in its own currency is not "foreign".
    expect(kinds(facts(positions.map((p) => ({ ...p, currency: 'XYZ' })), { displayCurrency: 'XYZ' }))).not.toContain('currency_exposure');
  });

  it('counts holdings well below cost and adds up the shortfall', () => {
    const list = facts([
      ...even(18),
      position({ symbol: 'DN1', value: 80, invested: 100, pnl: -20, pnlPercent: -20 }),
      position({ symbol: 'DN2', value: 95, invested: 100, pnl: -5, pnlPercent: -5 }),
      position({ symbol: 'NOCOST', value: 80, invested: 0, pnl: -20, pnlPercent: null }),
    ]);
    expect(list).toEqual([
      {
        id: 'holdings_underwater:1',
        kind: 'holdings_underwater',
        count: 1,
        shortfall: 20,
        thresholdPercent: INSIGHT_RULES.underwaterPercent,
        onlySymbol: 'DN1',
      },
    ]);
  });

  it('picks the mover that matters most in money and ties its id to the price date', () => {
    const list = facts(
      [
        ...even(18),
        position({ symbol: 'SMALL', value: 10, dayChange: 0.9, dayChangePercent: 9.9 }),
        position({ symbol: 'M&M', value: 100, dayChange: -4, dayChangePercent: -3.8 }),
        position({ symbol: 'QUIET', value: 100, dayChange: 2, dayChangePercent: 2 }),
      ],
      { summary: { pricesAsOf: '2026-12-18' } },
    );
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'big_mover', symbol: 'M&M', percent: -3.8, amount: -4, id: 'big_mover:M_M_CAD:2026-12-18' });
  });

  it('puts stale prices first', () => {
    const list = facts([position({ symbol: 'BIG', value: 500 }), ...even(5)], {
      summary: { pricesAsOf: '2026-12-18', stalePriceCount: 2, lastSync: { status: 'failed', finishedAt: null } },
    });
    expect(kinds(list)).toEqual(['prices_stale', 'holding_concentration']);
    expect(list[0]).toMatchObject({ staleCount: 2, syncFailed: true, id: 'prices_stale:2026-12-18' });
    expect(kinds(facts([], { summary: { stalePriceCount: 0, lastSync: { status: 'success', finishedAt: null } } }))).toEqual([]);
  });

  it('gives every fact a distinct id that the preferences endpoint accepts', () => {
    const list = facts(
      [
        position({ symbol: 'BIG CO/ÜBER', value: 400, currency: 'XYZ', sector: 'Tech & More', dayChange: 30, dayChangePercent: 8 }),
        position({ value: 300, currency: 'XYZ', sector: 'Tech & More', invested: 500, pnl: -200, pnlPercent: -40 }),
        position({ value: 200, sector: 'Other one' }),
        position({ value: 150 }),
        ...even(4, 20),
      ],
      { summary: { stalePriceCount: 1 } },
    );
    expect(kinds(list)).toEqual([
      'prices_stale',
      'holding_concentration',
      'sector_concentration',
      'currency_exposure',
      'holdings_underwater',
      'big_mover',
      'sector_unclassified',
    ]);
    const ids = list.map((fact) => fact.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[A-Za-z0-9_.:-]{1,160}$/);
    }
  });
});

describe('idPart', () => {
  it('keeps safe characters and replaces the rest', () => {
    expect(idPart('BRK.B')).toBe('BRK.B');
    expect(idPart('M&M Fin / A')).toBe('M_M_Fin_A');
    expect(idPart('')).toBe('_');
    expect(idPart('x'.repeat(100))).toHaveLength(48);
  });
});
