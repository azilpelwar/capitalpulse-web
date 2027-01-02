import { categoryIcon } from '@/features/spending/categories';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { displayCategoryLabel } from '@/features/spending/spendingView';
/**
 * Obviously fake fixtures for the period / recurring tests. No real merchants, cards or amounts.
 */
import type {
  InsightFlag,
  RecurringResponse,
  RecurringSeries,
  SpendingPeriod, SpendingReview } from '@/features/spending/periodContract';

/** Colour, label and icon for tests that don't look at them. */
export const testVisuals: CategoryVisuals = {
  slot: () => 1,
  label: (key) => displayCategoryLabel(key),
  icon: categoryIcon,
};

export function makePeriod(overrides: Partial<SpendingPeriod> = {}): SpendingPeriod {
  const daily = Array.from({ length: 14 }, (_, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    total: i === 9 ? 84.2 : i === 4 ? 60 : i === 11 ? 17.99 : 0,
  }));
  const previousDaily = Array.from({ length: 14 }, (_, i) => ({
    date: `2026-11-${String(i + 1).padStart(2, '0')}`,
    total: i === 2 ? 50 : i === 11 ? 17.99 : 0,
  }));
  return {
    currency: 'CAD',
    generatedAt: '2026-12-14T15:00:00.000Z',
    timezone: 'America/Toronto',
    preset: 'this_month',
    period: { from: '2026-12-01', to: '2026-12-14', days: 14 },
    previous: { from: '2026-11-01', to: '2026-11-14', days: 14, coverage: 'full' },
    totals: { spend: 162.19, count: 5, refunds: 20, moneyIn: 3000, moneyInCount: 1 },
    previousTotals: { spend: 67.99, count: 2, refunds: 0, moneyIn: 0, moneyInCount: 0 },
    daily,
    previousDaily,
    byCategory: [
      { category: 'dining', total: 84.2, count: 2, previousTotal: 0 },
      { category: 'groceries', total: 60, count: 2, previousTotal: 50 },
      { category: 'subscriptions', total: 17.99, count: 1, previousTotal: 17.99 },
    ],
    byMerchant: [
      { merchantKey: 'EXAMPLE CAFE', merchant: 'Example Cafe', category: 'dining', total: 84.2, count: 2, previousTotal: 0 },
      { merchantKey: 'EXAMPLE GROCER', merchant: 'Example Grocer', category: 'groceries', total: 60, count: 2, previousTotal: 50 },
      { merchantKey: 'EXAMPLE STREAM', merchant: 'Example Stream', category: 'subscriptions', total: 17.99, count: 1, previousTotal: 17.99 },
    ],
    transactions: [
      { id: 'bt_5a01', date: '2026-12-12', merchant: 'Example Stream', merchantKey: 'EXAMPLE STREAM', amount: 17.99, category: 'subscriptions', cardId: 'ba_1', cardLabel: 'Example Bank ••1111', pending: false, source: 'plaid' },
      { id: 'bt_7c1e', date: '2026-12-10', merchant: 'Example Cafe', merchantKey: 'EXAMPLE CAFE', amount: 42.1, category: 'dining', cardId: 'ba_1', cardLabel: 'Example Bank ••1111', pending: false, source: 'plaid' },
      { id: 'bt_7c1d', date: '2026-12-10', merchant: 'Example Cafe', merchantKey: 'EXAMPLE CAFE', amount: 42.1, category: 'dining', cardId: 'ba_1', cardLabel: 'Example Bank ••1111', pending: false, source: 'plaid' },
      { id: 'bt_3b00', date: '2026-12-05', merchant: 'Example Grocer', merchantKey: 'EXAMPLE GROCER', amount: 80, category: 'groceries', cardId: 'ba_2', cardLabel: 'Sample Card ••2222', pending: false, source: 'gmail' },
      { id: 'bt_3b01', date: '2026-12-05', merchant: 'Example Grocer', merchantKey: 'EXAMPLE GROCER', amount: -20, category: 'groceries', cardId: 'ba_2', cardLabel: 'Sample Card ••2222', pending: false, source: 'plaid' },
    ],
    transactionsTruncated: false,
    moneyIn: [
      { id: 'bt_55d0', date: '2026-12-08', description: 'Example Payroll', amount: 3000, accountLabel: 'Example Bank ••1111', source: 'plaid' },
    ],
    otherCurrencies: [],
    customCategories: [],
    ...overrides,
  };
}

export const STREAM_ID = 'rec_2245e279655f8827';
export const CLOUD_ID = 'rec_83807eb81ee7029d';

export function makeSeries(overrides: Partial<RecurringSeries> = {}): RecurringSeries {
  return {
    id: STREAM_ID,
    merchantKey: 'EXAMPLE STREAM',
    merchant: 'Example Stream',
    category: 'subscriptions',
    currency: 'CAD',
    cadence: 'monthly',
    amountType: 'fixed',
    typicalAmount: 17.99,
    monthlyEquivalent: 17.99,
    yearlyCost: 215.88,
    firstChargeDate: '2026-08-12',
    chargeCount: 5,
    lastCharge: { id: 'bt_5a01', date: '2026-12-12', amount: 17.99 },
    expectedNextDate: '2027-01-12',
    status: 'active',
    cardLabel: 'Example Bank ••1111',
    recentCharges: [
      { id: 'bt_5a01', date: '2026-12-12', amount: 17.99, pending: false },
      { id: 'bt_4f77', date: '2026-11-12', amount: 17.99, pending: false },
      { id: 'bt_3c20', date: '2026-10-12', amount: 14.99, pending: false },
    ],
    plannedCancel: null,
    ...overrides,
  };
}

export function makeFlag(kind: string, facts: Record<string, unknown>, overrides: Partial<InsightFlag> = {}): InsightFlag {
  return {
    id: `${kind}:test:2026-12-10`,
    kind,
    date: '2026-12-10',
    currency: 'CAD',
    seriesId: null,
    merchantKey: 'EXAMPLE CAFE',
    merchant: 'Example Cafe',
    category: 'dining',
    facts: { kind, ...facts },
    dismissed: false,
    ...overrides,
  };
}

export const PRICE_FLAG = makeFlag(
  'price_increase',
  { oldAmount: 14.99, newAmount: 17.99, since: '2026-11-12', increase: 3, increasePercent: 20.01, yearlyImpact: 36, cadence: 'monthly' },
  { id: `price_increase:${STREAM_ID}:2026-11-12`, seriesId: STREAM_ID, merchantKey: 'EXAMPLE STREAM', merchant: 'Example Stream', category: 'subscriptions' },
);

export const DUPLICATE_FLAG = makeFlag(
  'duplicate_charge',
  { amount: 42.1, dates: ['2026-12-10', '2026-12-10'], transactionIds: ['bt_7c1d', 'bt_7c1e'], cardLabel: 'Example Bank ••1111' },
  { id: 'duplicate_charge:b57417aa3429:2026-12-10:4210' },
);

export const RENEWAL_FLAG = makeFlag(
  'renewal_due',
  { expectedDate: '2026-12-21', daysUntil: 7, amount: 99, cadence: 'yearly' },
  { id: `renewal_due:${CLOUD_ID}:2026-12-21`, seriesId: CLOUD_ID, merchantKey: 'EXAMPLE CLOUD STORAGE', merchant: 'Example Cloud Storage', category: 'subscriptions' },
);

export function makeRecurring(overrides: Partial<RecurringResponse> = {}): RecurringResponse {
  return {
    currency: 'CAD',
    generatedAt: '2026-12-14T15:00:00.000Z',
    timezone: 'America/Toronto',
    since: '2024-11-14',
    recurring: [
      makeSeries(),
      makeSeries({
        id: CLOUD_ID,
        merchantKey: 'EXAMPLE CLOUD STORAGE',
        merchant: 'Example Cloud Storage',
        cadence: 'yearly',
        typicalAmount: 99,
        monthlyEquivalent: 8.25,
        yearlyCost: 99,
        firstChargeDate: '2024-12-21',
        chargeCount: 2,
        lastCharge: { id: 'bt_1b9e', date: '2025-12-21', amount: 99 },
        expectedNextDate: '2026-12-21',
        recentCharges: [
          { id: 'bt_1b9e', date: '2025-12-21', amount: 99, pending: false },
          { id: 'bt_0a44', date: '2024-12-21', amount: 99, pending: false },
        ],
      }),
    ],
    upcoming: [
      { seriesId: CLOUD_ID, merchant: 'Example Cloud Storage', category: 'subscriptions', cadence: 'yearly', expectedDate: '2026-12-21', daysUntil: 7, amount: 99, currency: 'CAD', plannedCancel: false },
    ],
    flags: [RENEWAL_FLAG, DUPLICATE_FLAG, PRICE_FLAG],
    savings: { currency: 'CAD', yearly: 135, oneOff: 42.1, plannedCancelYearly: 0, flaggedSeries: 2, otherCurrencies: [] },
    muted: [],
    customCategories: [],
    ...overrides,
  };
}

export function makeReview(overrides: Partial<SpendingReview> = {}): SpendingReview {
  const purchase = (id: string, date: string, merchant: string, amount: number, category: string) => ({
    id, date, merchant, merchantKey: merchant.toUpperCase(), amount, category, cardLabel: 'Example Bank ••1111',
  });
  return {
    from: '2026-12-01',
    to: '2026-12-14',
    currency: 'CAD',
    invested: 500,
    investedCount: 1,
    largest: [
      purchase('bt_3b00', '2026-12-05', 'Example Grocer', 80, 'groceries'),
      purchase('bt_7c1e', '2026-12-10', 'Example Cafe', 42.1, 'dining'),
      purchase('bt_5a01', '2026-12-12', 'Example Stream', 17.99, 'subscriptions'),
    ],
    incomeSources: [{ key: 'EXAMPLE PAYROLL', name: 'Example Payroll', total: 3000, count: 1 }],
    investments: {
      currency: 'CAD',
      start: { date: '2026-12-01', value: 1000 },
      end: { date: '2026-12-14', value: 1600 },
      change: 600,
      bought: 500,
      sold: 0,
      income: 5,
      priceChange: 100,
      cashChange: 0,
      unknownSources: [],
      missingRates: [],
    },
    missingStatements: [],
    compareComplete: true,
    ...overrides,
  };
}
