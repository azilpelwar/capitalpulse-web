/**
 * Obviously fake fixtures for spending tests. No real merchants, cards or amounts.
 */
import type { SpendingSummary } from '@/features/spending/contract';

export const FIXED_NOW = Date.parse('2026-12-14T15:00:00.000Z');

export function makeSummary(overrides: Partial<SpendingSummary> = {}): SpendingSummary {
  const daily = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 10, 15 + i));
    return { date: d.toISOString().slice(0, 10), total: i % 3 === 0 ? 0 : 10 + i };
  });
  return {
    currency: 'CAD',
    generatedAt: '2026-12-14T14:55:00.000Z',
    timezone: 'America/Toronto',
    lastTransactionAt: '2026-12-14T13:00:00.000Z',
    sources: [
      { source: 'plaid', institution: 'Example Bank', lastSyncAt: '2026-12-14T13:00:00.000Z', status: 'ok' },
      { source: 'plaid', institution: 'Sample Card Co', lastSyncAt: '2026-12-14T12:00:00.000Z', status: 'ok' },
    ],
    today: { total: 42.5, count: 2 },
    week: { total: 310.25, count: 11 },
    month: {
      total: 1234.56,
      count: 40,
      label: 'December 2026',
      previousMonthToDateTotal: 1000,
    },
    byCategory: [
      { category: 'groceries', total: 500, count: 10 },
      { category: 'dining', total: 300, count: 8 },
      { category: 'transport', total: 200, count: 6 },
      { category: 'subscriptions', total: 120, count: 4 },
      { category: 'shopping', total: 80, count: 3 },
      { category: 'other', total: 34.56, count: 9 },
    ],
    byCard: [
      { cardId: 'card_a', label: 'Example Visa', institution: 'Example Bank', last4: '0000', total: 900, count: 30 },
      { cardId: 'card_b', label: 'Sample Mastercard', institution: 'Sample Card Co', last4: '1111', total: 334.56, count: 10 },
    ],
    daily,
    recent: [
      { id: 't1', date: '2026-12-14', merchant: 'Example Grocer', amount: 30, category: 'groceries', cardLabel: 'Example Visa ••0000', pending: true, source: 'plaid' },
      { id: 't2', date: '2026-12-14', merchant: 'Sample Cafe', amount: 12.5, category: 'dining', cardLabel: 'Sample Mastercard ••1111', pending: false, source: 'plaid' },
      { id: 't3', date: '2026-12-13', merchant: 'Demo Transit', amount: 3.3, category: 'transport', cardLabel: 'Example Visa ••0000', pending: false, source: 'plaid' },
      { id: 't4', date: '2026-12-12', merchant: 'Test Store', amount: -20, category: 'shopping', cardLabel: 'Example Visa ••0000', pending: false, source: 'plaid' },
      { id: 't5', date: '2026-12-11', merchant: 'Placeholder Streaming', amount: 9.99, category: 'subscriptions', cardLabel: 'Sample Mastercard ••1111', pending: false, source: 'plaid' },
      { id: 't6', date: '2026-12-10', merchant: 'Fake Pharmacy', amount: 15, category: 'health', cardLabel: 'Example Visa ••0000', pending: false, source: 'plaid' },
    ],
    otherCurrencies: [{ currency: 'USD', monthTotal: 45 }],
    ...overrides,
  };
}

export function makeEmptySummary(): SpendingSummary {
  return makeSummary({
    sources: [],
    lastTransactionAt: null,
    today: { total: 0, count: 0 },
    week: { total: 0, count: 0 },
    month: { total: 0, count: 0, label: 'December 2026', previousMonthToDateTotal: null },
    byCategory: [],
    byCard: [],
    daily: [],
    recent: [],
    otherCurrencies: [],
  });
}
