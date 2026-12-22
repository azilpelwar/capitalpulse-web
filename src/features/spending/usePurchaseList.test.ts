// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { purchasesCsv } from '@/features/spending/exportPurchasesCsv';
import { makePeriod } from '@/features/spending/periodTestFixtures';
import { filterPurchases, usePurchaseList } from '@/features/spending/usePurchaseList';

const label = (key: string) => key;
const base = makePeriod().transactions;
const many = Array.from({ length: 60 }, (_, i) => ({
  ...base[0]!,
  id: `t${i}`,
  amount: i < 3 ? 250 : 5,
  pending: i === 0,
  cardId: i % 2 === 0 ? 'ba_1' : 'ba_2',
}));

describe('purchase list filters', () => {
  it('narrows by card, pending and amount', () => {
    const none = { search: '', category: null, focus: null };
    expect(filterPurchases(base, { ...none, card: 'ba_2' }, label)).toHaveLength(2);
    expect(filterPurchases(many, { ...none, pendingOnly: true }, label)).toHaveLength(1);
    expect(filterPurchases(many, { ...none, minAmount: 100 }, label)).toHaveLength(3);
    expect(filterPurchases(many, { ...none, card: 'ba_1', minAmount: 100 }, label)).toHaveLength(2);
  });

  it('gives a page at a time and goes back to the first page when the filters change', () => {
    const { result } = renderHook(() => usePurchaseList({ transactions: many, category: null, focus: null, categoryLabel: label }));
    expect(result.current.rows).toHaveLength(25);
    expect(result.current.matching).toHaveLength(60);
    expect(result.current.pendingCount).toBe(1);
    expect(result.current.largeCount).toBe(3);
    act(() => result.current.setPage(3));
    expect(result.current.rows).toHaveLength(10);
    act(() => result.current.setCard('ba_1'));
    expect(result.current.page).toBe(1);
    expect(result.current.matching).toHaveLength(30);
    act(() => result.current.setPageSize(10));
    expect(result.current.rows).toHaveLength(10);
    // Day totals cover every matching row, not only the page.
    expect(result.current.dayTotals.get(many[0]!.date)?.count).toBe(30);
  });

  it('stops filtering by a card that is no longer in the range', () => {
    const { result, rerender } = renderHook(
      ({ transactions }) => usePurchaseList({ transactions, category: null, focus: null, categoryLabel: label }),
      { initialProps: { transactions: many } },
    );
    act(() => result.current.setCard('ba_2'));
    rerender({ transactions: many.filter((tx) => tx.cardId === 'ba_1') });
    expect(result.current.card).toBeNull();
    expect(result.current.matching).toHaveLength(30);
  });
});

describe('purchasesCsv', () => {
  it('writes one line per purchase with real digits', () => {
    const csv = purchasesCsv(base, 'CAD', (key) => key.toUpperCase());
    const lines = csv.split(/\r?\n/);
    expect(lines[0]).toBe('Date,Merchant,Category,Account,Amount,Currency,Status');
    expect(lines).toHaveLength(base.length + 1);
    expect(lines[1]).toBe('2026-12-12,Example Stream,SUBSCRIPTIONS,Example Bank ••1111,17.99,CAD,Posted');
  });
});
