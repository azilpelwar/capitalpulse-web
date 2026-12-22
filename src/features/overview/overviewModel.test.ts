import { describe, expect, it } from 'vitest';
import {
  bestAndWorstToday,
  buildLots,
  buildMovers,
  buildPositions,
  buildSplits,
  foldRows,
  monthMove,
  mapTileCount,
  MAP_RULES,
  positionsFromAnalytics,
  topShare,
  type OverviewHolding,
} from '@/features/overview/overviewModel';

// 1 USD = 2 CAD, to make conversions obvious.
const convert = (amount: number, from: string, to: string) => {
  if (from === to) return amount;
  if (from === 'USD' && to === 'CAD') return amount * 2;
  if (from === 'CAD' && to === 'USD') return amount / 2;
  return amount;
};

function holding(partial: Partial<OverviewHolding> & { symbol: string }): OverviewHolding {
  return {
    shares: 1,
    averagePurchasePrice: 1,
    currency: 'CAD',
    totalInvested: 100,
    currentValue: 100,
    ...partial,
  };
}

describe('buildPositions', () => {
  it('converts each holding at its own rate and works out shares, largest first', () => {
    const positions = buildPositions(
      [
        holding({ symbol: 'AAA', currency: 'CAD', currentValue: 100, totalInvested: 80, pnl: 20 }),
        holding({ symbol: 'BBB', currency: 'USD', currentValue: 150, totalInvested: 200, pnl: -50 }),
      ],
      'CAD',
      convert,
    );
    expect(positions.map((p) => p.symbol)).toEqual(['BBB', 'AAA']);
    expect(positions[0]).toMatchObject({ value: 300, invested: 400, pnl: -100, pnlPercent: -25, share: 75 });
    expect(positions[1]).toMatchObject({ value: 100, pnl: 20, pnlPercent: 25, share: 25 });
  });

  it('adds up the same security held in two accounts and lists both places', () => {
    const [position] = buildPositions(
      [
        holding({ symbol: 'AAA', currentValue: 100, totalInvested: 50, institutionName: 'First Broker', dayChange: 2 }),
        holding({ symbol: 'aaa', currentValue: 300, totalInvested: 250, institutionName: 'Second Broker', dayChange: 6 }),
      ],
      'CAD',
      convert,
    );
    expect(position).toMatchObject({ value: 400, invested: 300, pnl: 100, dayChange: 8, share: 100 });
    expect(position?.accounts).toEqual(['First Broker', 'Second Broker']);
    expect(position?.dayChangePercent).toBeCloseTo((8 / 392) * 100, 6);
  });

  it('derives the day amount from the percentage, and leaves it unknown when the API sends neither', () => {
    const positions = buildPositions(
      [
        holding({ symbol: 'PCT', currentValue: 110, dayChangePercent: 10 }),
        holding({ symbol: 'NONE', currentValue: 50, dayChange: null, dayChangePercent: null }),
      ],
      'CAD',
      convert,
    );
    const pct = positions.find((p) => p.symbol === 'PCT');
    expect(pct?.dayChange).toBeCloseTo(10, 6);
    expect(pct?.dayChangePercent).toBeCloseTo(10, 6);
    expect(positions.find((p) => p.symbol === 'NONE')).toMatchObject({ dayChange: null, dayChangePercent: null });
  });

  it('falls back to the broker label, and to cost when there is no current value', () => {
    const [position] = buildPositions(
      [holding({ symbol: 'X', currentValue: undefined, currentPrice: undefined, totalInvested: 70, broker: 'kite' })],
      'CAD',
      convert,
    );
    expect(position).toMatchObject({ value: 70, pnl: 0, accounts: ['Kite'], sector: null, pnlPercent: 0 });
    // A holding typed in by hand has no institution: named as what it is, not by its key.
    const [byHand] = buildPositions([holding({ symbol: 'Y', broker: 'manual' })], 'CAD', convert);
    expect(byHand?.accounts).toEqual(['Added by hand']);
  });

  it('skips rows without a symbol and survives an empty list', () => {
    expect(buildPositions([], 'CAD', convert)).toEqual([]);
    expect(buildPositions([holding({ symbol: '  ' })], 'CAD', convert)).toEqual([]);
  });
});

describe('movers', () => {
  const positions = buildPositions(
    [
      holding({ symbol: 'UP1', currentValue: 110, totalInvested: 100, pnl: 10, dayChange: 5 }),
      holding({ symbol: 'UP2', currentValue: 220, totalInvested: 100, pnl: 120, dayChange: 1 }),
      holding({ symbol: 'DN1', currentValue: 90, totalInvested: 100, pnl: -10, dayChange: -9 }),
      holding({ symbol: 'FLAT', currentValue: 100, totalInvested: 100, pnl: 0 }),
    ],
    'CAD',
    convert,
  );

  it('ranks by amount for the chosen period and leaves flat or unknown moves out', () => {
    const today = buildMovers(positions, 'today');
    expect(today.gaining.map((m) => m.position.symbol)).toEqual(['UP1', 'UP2']);
    expect(today.losing.map((m) => m.position.symbol)).toEqual(['DN1']);

    const all = buildMovers(positions, 'all', 1);
    expect(all.gaining.map((m) => m.position.symbol)).toEqual(['UP2']);
    expect(all.losing[0]).toMatchObject({ amount: -10, percent: -10 });
  });

  it('names the best and worst of the day by percentage', () => {
    const { best, worst } = bestAndWorstToday(positions);
    expect(best?.symbol).toBe('UP1');
    expect(worst?.symbol).toBe('DN1');
    expect(bestAndWorstToday([])).toEqual({ best: null, worst: null });
  });

  it('adds up the share of the largest positions', () => {
    expect(topShare(positions, 2)).toBeCloseTo(((220 + 110) / 520) * 100, 6);
  });
});

describe('buildSplits', () => {
  const allocation = {
    byCurrency: [
      { currency: 'CAD', value: 100 },
      { currency: 'USD', value: 50 },
    ],
    byBroker: [{ broker: 'first broker', value: 0, byCurrency: [{ currency: 'CAD', value: 100 }, { currency: 'USD', value: 50 }] }],
    byAccountType: [{ type: 'tfsa', value: 0, byCurrency: [{ currency: 'CAD', value: 100 }] }],
  };

  it('offers currency, institution and account type from the allocation, in the display currency', () => {
    const splits = buildSplits(allocation, [], 'CAD', convert);
    expect(splits.map((s) => s.dimension)).toEqual(['currency', 'institution', 'account']);
    expect(splits[0]?.rows).toEqual([
      { key: 'CAD', label: 'CAD', value: 100, percent: 50 },
      { key: 'USD', label: 'USD', value: 100, percent: 50 },
    ]);
    expect(splits[1]?.rows[0]).toMatchObject({ label: 'First Broker', value: 200, percent: 100 });
    expect(splits[2]?.rows[0]).toMatchObject({ label: 'TFSA', value: 100 });
  });

  it('adds the sector split only when a holding carries a sector, with the rest as Unclassified', () => {
    const noSectors = buildPositions([holding({ symbol: 'A' })], 'CAD', convert);
    expect(buildSplits(allocation, noSectors, 'CAD', convert).some((s) => s.dimension === 'sector')).toBe(false);

    const withSectors = buildPositions(
      [
        holding({ symbol: 'A', currentValue: 300, sector: 'A brand new sector' }),
        holding({ symbol: 'B', currentValue: 100, sector: ' ' }),
      ],
      'CAD',
      convert,
    );
    const sector = buildSplits(allocation, withSectors, 'CAD', convert).find((s) => s.dimension === 'sector');
    expect(sector?.rows).toEqual([
      { key: 'A brand new sector', label: 'A Brand New Sector', value: 300, percent: 75 },
      { key: 'Unclassified', label: 'Unclassified', value: 100, percent: 25 },
    ]);
  });

  it('returns nothing for a missing allocation', () => {
    expect(buildSplits(undefined, [], 'CAD', convert)).toEqual([]);
  });

  it('folds rows past the limit into Other', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ key: `k${i}`, label: `K${i}`, value: 10, percent: 10 }));
    const { rows: folded, folded: count } = foldRows(rows, 8);
    expect(folded).toHaveLength(9);
    expect(count).toBe(2);
    expect(folded[8]).toEqual({ key: '__other__', label: 'Other', value: 20, percent: 20 });
    expect(foldRows(rows.slice(0, 3), 8)).toEqual({ rows: rows.slice(0, 3), folded: 0 });
  });
});

describe('gain per row of a split', () => {
  const held = [
    holding({ symbol: 'A', institutionName: 'First Broker', pnl: 5, totalInvested: 50, assetType: 'stock', accountType: 'tfsa' }),
    holding({ symbol: 'B', institutionName: 'First Broker', currency: 'USD', pnl: 10, totalInvested: 25, assetType: 'etf', accountType: 'TFSA' }),
    holding({ symbol: 'C', broker: 'kite', pnl: -4, totalInvested: 0, assetType: 'stock' }),
  ];
  const splits = buildSplits(
    {
      byCurrency: [{ currency: 'CAD', value: 100 }, { currency: 'USD', value: 50 }],
      byBroker: [{ broker: 'First Broker', value: 120 }, { broker: 'kite', value: 30 }, { broker: 'Savings Bank', value: 10 }],
      byAccountType: [{ type: 'tfsa', value: 120 }],
    },
    buildPositions(held, 'CAD', convert),
    'CAD',
    convert,
    held,
  );
  const rowsOf = (dimension: string) => splits.find((split) => split.dimension === dimension)?.rows ?? [];

  it('puts the converted gain and return of the holdings behind a row on it', () => {
    expect(rowsOf('institution').find((row) => row.label === 'First Broker')).toMatchObject({ gain: 25, gainPercent: 25 });
    expect(rowsOf('institution').find((row) => row.label === 'Kite')).toMatchObject({ gain: -4, gainPercent: null });
    expect(rowsOf('currency').find((row) => row.key === 'USD')).toMatchObject({ gain: 20, gainPercent: 40 });
    expect(rowsOf('account')[0]).toMatchObject({ key: 'tfsa', gain: 25 });
  });

  it('has no gain for a row with no holding behind it, such as a cash balance', () => {
    expect(rowsOf('institution').find((row) => row.label === 'Savings Bank')).toMatchObject({ gain: null, gainPercent: null });
  });

  it('adds an asset class view from whatever classes the holdings carry', () => {
    expect(rowsOf('assetClass').map((row) => row.label).sort()).toEqual(['ETF', 'Stock']);
    expect(rowsOf('assetClass').find((row) => row.label === 'ETF')).toMatchObject({ gain: 20 });
    // One class only: the view would say nothing.
    const single = buildSplits({ byCurrency: [{ currency: 'CAD', value: 1 }] }, [], 'CAD', convert, held.slice(0, 1));
    expect(single.some((split) => split.dimension === 'assetClass')).toBe(false);
  });

  it('leaves gains off when the holdings are not given', () => {
    const plain = buildSplits({ byCurrency: [{ currency: 'CAD', value: 100 }] }, [], 'CAD', convert);
    expect(plain[0]?.rows[0]).not.toHaveProperty('gain');
  });
});

describe('monthMove', () => {
  const closes = (first: number, last: number, length = 30) =>
    Array.from({ length }, (_, index) => (index === length - 1 ? last : first));

  it('reads the move from the close a month of trading days back', () => {
    expect(monthMove(closes(100, 110), 220)).toEqual({ amount: expect.closeTo(20, 6), percent: expect.closeTo(10, 6) });
    expect(monthMove(closes(100, 80), 80)?.amount).toBeCloseTo(-20);
  });

  it('is unknown when the line is shorter than a month or has no usable price', () => {
    expect(monthMove(closes(100, 110, 21), 220)).toBeNull();
    expect(monthMove(closes(0, 110), 220)).toBeNull();
    expect(monthMove(null, 220)).toBeNull();
  });

  it('ranks the one-month movers with it', () => {
    const positions = buildPositions(
      [holding({ symbol: 'UP', currentValue: 110 }), holding({ symbol: 'DOWN', currentValue: 90 }), holding({ symbol: 'NEW', currentValue: 50 })],
      'CAD',
      convert,
    );
    const month = (symbol: string) => (symbol === 'UP' ? closes(100, 110) : symbol === 'DOWN' ? closes(100, 90) : null);
    const movers = buildMovers(positions, 'month', 3, (position) => monthMove(month(position.symbol), position.value));
    expect(movers.gaining.map((m) => m.position.symbol)).toEqual(['UP']);
    expect(movers.losing.map((m) => m.position.symbol)).toEqual(['DOWN']);
  });
});

describe('positionsFromAnalytics', () => {
  it('merges top holdings with winners and losers when holdings cannot be loaded', () => {
    const positions = positionsFromAnalytics(
      { topHoldings: [{ symbol: 'AAA', value: 100, pnl: 20, currency: 'USD', companyName: 'Triple A' }] },
      {
        winners: [{ symbol: 'AAA', pnl: 20, pnlPercentage: 25, currency: 'USD' }],
        losers: [{ symbol: 'ZZZ', pnl: -10, currentValue: 40, currency: 'CAD' }],
      },
      400,
      'CAD',
      convert,
    );
    expect(positions.map((p) => p.symbol)).toEqual(['AAA', 'ZZZ']);
    expect(positions[0]).toMatchObject({ value: 200, pnl: 40, pnlPercent: 25, share: 50, name: 'Triple A', dayChange: null });
    expect(positions[1]).toMatchObject({ value: 40, pnl: -10, invested: 50, pnlPercent: -20, share: 10 });
  });
});

describe('labels from raw keys', () => {
  it('never shows a raw key for a currency, institution, account type or sector', () => {
    const positions = buildPositions(
      [holding({ symbol: 'A', currentValue: 300, sector: 'information_technology', broker: 'xqzt' })],
      'CAD',
      convert,
    );
    const splits = buildSplits(
      {
        byCurrency: [{ currency: 'cad', value: 300 }],
        byBroker: [{ broker: 'xqzt', value: 200 }, { broker: 'mutual Funds', value: 100 }],
        byAccountType: [{ type: 'spousal_rrsp', value: 200 }, { type: 'etf', value: 100 }],
      },
      positions,
      'CAD',
      convert,
    );
    const labels = (dimension: string) => splits.find((s) => s.dimension === dimension)?.rows.map((r) => r.label);
    expect(labels('currency')).toEqual(['CAD']);
    expect(labels('institution')).toEqual(['XQZT', 'Mutual Funds']);
    expect(labels('account')).toEqual(['Spousal RRSP', 'ETF']);
    expect(labels('sector')).toEqual(['Information Technology']);
  });

  it('calls a missing account type Other accounts and a hand-entered one Added by hand', () => {
    const splits = buildSplits(
      {
        byAccountType: [
          { type: null as unknown as string, value: 500 },
          { type: 'unknown', value: 100 },
          { type: 'manual', value: 200 },
          { type: 'tfsa', value: 200 },
        ],
      },
      [],
      'CAD',
      convert,
    );
    const rows = splits.find((s) => s.dimension === 'account')?.rows ?? [];
    // null and "unknown" are one bucket, and nothing is labelled "Manual".
    expect(rows.map((r) => [r.label, r.value])).toEqual([
      ['Other accounts', 600],
      ['Added by hand', 200],
      ['TFSA', 200],
    ]);
    expect(rows[0]?.note).toMatch(/not on record/);
    expect(rows[2]?.note).toBeUndefined();
  });
});

describe('unknown cost', () => {
  const holdings: OverviewHolding[] = [
    holding({ symbol: 'KNOWN', institutionName: 'First Broker', currentValue: 120, totalInvested: 100, pnl: 20 }),
    holding({
      symbol: 'NOCOST',
      institutionName: 'First Broker',
      currentValue: 400,
      costKnown: false,
      totalInvested: null,
      averagePurchasePrice: null,
      pnl: null,
    }),
    // Half of this security has a cost.
    holding({ symbol: 'HALF', institutionName: 'Second Broker', currentValue: 50, totalInvested: 40, pnl: 10 }),
    holding({ symbol: 'HALF', institutionName: 'Third Broker', currentValue: 50, costKnown: false, totalInvested: null, pnl: null }),
  ];

  it('gives a holding without cost no gain instead of a gain of zero', () => {
    const positions = buildPositions(holdings, 'CAD', convert);
    const noCost = positions.find((p) => p.symbol === 'NOCOST');
    expect(noCost).toMatchObject({ value: 400, invested: 0, pnl: null, pnlPercent: null, costKnown: false });
    // A security with some cost known reports the gain over that part only.
    expect(positions.find((p) => p.symbol === 'HALF')).toMatchObject({ value: 100, invested: 40, pnl: 10, pnlPercent: 25, costKnown: true, lots: 2 });
    expect(buildLots(holdings, 'CAD', convert).map((lot) => lot.gain)).toEqual([20, null, 10, null]);
  });

  it('leaves it out of the all-time movers and the gain per institution', () => {
    const positions = buildPositions(holdings, 'CAD', convert);
    const movers = buildMovers(positions, 'all');
    expect([...movers.gaining, ...movers.losing].map((m) => m.position.symbol)).toEqual(['KNOWN', 'HALF']);
    const rows =
      buildSplits(
        { byBroker: [{ broker: 'First Broker', value: 300 }, { broker: 'Third Broker', value: 400 }] },
        positions,
        'CAD',
        convert,
        holdings,
      ).find((split) => split.dimension === 'institution')?.rows ?? [];
    expect(rows.find((r) => r.label === 'First Broker')).toMatchObject({ gain: 20, gainPercent: 20 });
    expect(rows.find((r) => r.label === 'Third Broker')).toMatchObject({ gain: null, gainPercent: null });
  });

  it('still reads responses from before the cost fields could be null', () => {
    const [position] = buildPositions([holding({ symbol: 'OLD', currentValue: 150, totalInvested: 100 })], 'CAD', convert);
    expect(position).toMatchObject({ pnl: 50, pnlPercent: 50, costKnown: true });
  });
});

describe('mapTileCount', () => {
  // A long tail: a few large positions, then many small ones.
  const values = Array.from({ length: 190 }, (_, i) => 1000 / Math.pow(i + 1, 0.85));

  it('draws more boxes on a wide screen than on a phone, and never all of a long tail', () => {
    const phone = mapTileCount(values, 328, 320);
    const desktop = mapTileCount(values, 560, 320);
    expect(phone).toBeGreaterThan(MAP_RULES.minTiles);
    expect(desktop).toBeGreaterThan(phone);
    expect(desktop).toBeLessThanOrEqual(MAP_RULES.maxTiles);
    expect(desktop).toBeLessThan(values.length);
  });

  it('keeps every box large enough to read', () => {
    const count = mapTileCount(values, 328, 320);
    const drawn = values.slice(0, count);
    const smallest = (drawn[drawn.length - 1] as number) / drawn.reduce((sum, v) => sum + v, 0);
    expect(smallest * 328 * 320).toBeGreaterThanOrEqual(MAP_RULES.minTileArea);
  });

  it('draws everything when it fits, and does not leave a single one out', () => {
    expect(mapTileCount([50, 30, 20], 328, 320)).toBe(3);
    expect(mapTileCount([100, 100, 100, 100, 100, 100, 1], 328, 320)).toBe(7);
    expect(mapTileCount([], 328, 320)).toBe(0);
    expect(mapTileCount([5, 0, -2], 328, 320)).toBe(1);
  });

  it('honours a fixed cap and has a default before it is measured', () => {
    expect(mapTileCount(values, 560, 320, 3)).toBe(3);
    expect(mapTileCount(values, 0, 320)).toBe(MAP_RULES.unmeasuredTiles);
  });
});
