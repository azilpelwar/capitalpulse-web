import { describe, expect, it } from 'vitest';
import type { ExchangeRates } from '@/types/currency';
import {
  CASH_SLICE,
  convertAllocationForDisplay,
  convertMixedCurrencyTotals,
} from '@/utils/currencyTotals';
import { convertCurrency } from '@/utils/fx';

const rates: ExchangeRates = { USD: 1, CAD: 1.35, INR: 83 };

const convertAmount = (amount: number, from: string, to: string) =>
  convertCurrency(amount, from, to, rates);

describe('convertMixedCurrencyTotals', () => {
  it('converts an INR gain and a USD loss separately', () => {
    const result = convertMixedCurrencyTotals({
      summary: {
        totalValue: 9300,
        totalInvested: 5650,
        totalPnl: 3650,
        dayChange: 73,
      },
      allocation: {
        byCurrency: [
          { currency: 'INR', value: 8300 },
          { currency: 'USD', value: 1000 },
        ],
      },
      performance: {
        byCurrency: [
          { currency: 'INR', value: 8300, invested: 4150, pnl: 4150, dayChange: 83 },
          { currency: 'USD', value: 1000, invested: 1500, pnl: -500, dayChange: -10 },
        ],
      },
      displayCurrency: 'USD',
      convertAmount,
    });

    expect(result.totalValue).toBeCloseTo(1100, 5);
    expect(result.totalInvested).toBeCloseTo(1550, 5);
    expect(result.totalPnl).toBeCloseTo(-450, 5);
    expect(result.dayChange).toBeCloseTo(-9, 5);
    expect(result.returnPercentage).toBeCloseTo((-450 / 1550) * 100, 5);
    expect(result.dayChangePercentage).toBeCloseTo((-9 / 1109) * 100, 5);
    expect(result.conversionRatio).toBeUndefined();
  });

  it('converts a single currency into the display currency', () => {
    const result = convertMixedCurrencyTotals({
      summary: { totalValue: 270, totalInvested: 135, totalPnl: 135, dayChange: 27 },
      performance: {
        byCurrency: [{ currency: 'CAD', value: 270, invested: 135, pnl: 135, dayChange: 27 }],
      },
      displayCurrency: 'USD',
      convertAmount,
    });

    expect(result.totalValue).toBeCloseTo(200, 5);
    expect(result.totalInvested).toBeCloseTo(100, 5);
    expect(result.totalPnl).toBeCloseTo(100, 5);
    expect(result.dayChange).toBeCloseTo(20, 5);
    expect(result.returnPercentage).toBeCloseTo(100, 5);
    expect(result.dayChangePercentage).toBeCloseTo((20 / 180) * 100, 5);
  });

  it('returns zeros for an empty input', () => {
    expect(
      convertMixedCurrencyTotals({
        displayCurrency: 'USD',
        convertAmount,
      }),
    ).toEqual({
      totalValue: 0,
      cashValue: 0,
      netWorth: 0,
      totalInvested: 0,
      totalPnl: 0,
      dayChange: 0,
      returnPercentage: 0,
      dayChangePercentage: 0,
    });
  });

  it('returns 0 percentages when the denominators are 0', () => {
    const result = convertMixedCurrencyTotals({
      performance: {
        byCurrency: [{ currency: 'USD', value: 50, invested: 0, pnl: 50, dayChange: 50 }],
      },
      displayCurrency: 'USD',
      convertAmount,
    });

    expect(result.totalValue).toBe(50);
    expect(result.totalPnl).toBe(50);
    expect(result.returnPercentage).toBe(0);
    expect(result.dayChangePercentage).toBe(0);
  });

  it('keeps the value-ratio fallback when per-currency performance is missing', () => {
    const result = convertMixedCurrencyTotals({
      summary: {
        totalValue: 9300,
        totalInvested: 5650,
        totalPnl: 3650,
        dayChange: 73,
      },
      allocation: {
        byCurrency: [
          { currency: 'INR', value: 8300 },
          { currency: 'USD', value: 1000 },
        ],
      },
      displayCurrency: 'USD',
      convertAmount,
    });

    const ratio = 1100 / 9300;
    expect(result.totalValue).toBeCloseTo(1100, 5);
    expect(result.totalInvested).toBeCloseTo(5650 * ratio, 5);
    expect(result.totalPnl).toBeCloseTo(3650 * ratio, 5);
    expect(result.dayChange).toBeCloseTo(73 * ratio, 5);
    expect(result.conversionRatio).toBeCloseTo(ratio, 5);
  });
});

describe('cash balances in net worth', () => {
  const cash = {
    accounts: [
      { id: 'a', institution: 'Wealthsimple', accountType: 'checking', currency: 'CAD', balance: 1350 },
      { id: 'b', institution: 'Wealthsimple', accountType: 'checking', currency: 'USD', balance: 100 },
      { id: 'c', institution: 'RBC', accountType: 'savings', currency: 'CAD', balance: 2700 },
    ],
    byCurrency: [
      { currency: 'CAD', value: 4050, accountsCount: 2 },
      { currency: 'USD', value: 100, accountsCount: 1 },
    ],
  };

  it('converts each cash currency on its own and adds it to net worth, not to investments', () => {
    const result = convertMixedCurrencyTotals({
      summary: { totalValue: 270 },
      allocation: { byCurrency: [{ currency: 'CAD', value: 270 }], cash },
      performance: {
        byCurrency: [{ currency: 'CAD', value: 270, invested: 135, pnl: 135, dayChange: 0 }],
      },
      displayCurrency: 'USD',
      convertAmount,
    });
    expect(result.totalValue).toBeCloseTo(200, 5);
    expect(result.cashValue).toBeCloseTo(3000 + 100, 5); // 4050 CAD = 3000 USD
    expect(result.netWorth).toBeCloseTo(3300, 5);
    expect(result.returnPercentage).toBeCloseTo(100, 5); // cash never changes the return
  });

  it('is zero when nothing is linked', () => {
    const result = convertMixedCurrencyTotals({
      summary: { totalValue: 100 },
      performance: { byCurrency: [{ currency: 'USD', value: 100, invested: 100, pnl: 0 }] },
      displayCurrency: 'USD',
      convertAmount,
    });
    expect(result.cashValue).toBe(0);
    expect(result.netWorth).toBe(100);
  });

  it('adds cash to the currency, institution and a Cash account-type slice', () => {
    const out = convertAllocationForDisplay(
      {
        byCurrency: [{ currency: 'CAD', value: 1350 }],
        byBroker: [{ broker: 'Wealthsimple', value: 1350 }],
        byAccountType: [{ type: 'tfsa', value: 1350 }],
        topHoldings: [{ symbol: 'XEQT', value: 1350, currency: 'CAD' }],
        cash,
      },
      'USD',
      convertAmount,
    )!;
    const pick = <T extends { value?: number }>(rows: T[] | undefined, key: keyof T) =>
      Object.fromEntries((rows || []).map((r) => [String(r[key]), Math.round(r.value || 0)]));

    expect(pick(out.byCurrency, 'currency')).toEqual({ CAD: 4000, USD: 100 });
    expect(pick(out.byBroker, 'broker')).toEqual({ Wealthsimple: 2100, RBC: 2000 });
    expect(pick(out.byAccountType, 'type')).toEqual({ [CASH_SLICE]: 3100, tfsa: 1000 });
    const pct = (out.byAccountType || []).reduce((s, r) => s + (r.percentage || 0), 0);
    expect(pct).toBeCloseTo(100, 5);
    // Top holdings stay a share of investments.
    expect(out.topHoldings?.[0]?.percentage).toBeCloseTo(100, 5);
  });
});
