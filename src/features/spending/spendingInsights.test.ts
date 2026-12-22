import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAmountsHidden } from '@/design/amountVisibility';
import {
  CLOUD_ID,
  DUPLICATE_FLAG,
  PRICE_FLAG,
  RENEWAL_FLAG,
  STREAM_ID,
  makeFlag,
  makeRecurring,
  makeSeries,
} from '@/features/spending/periodTestFixtures';
import {
  flagShortLabel,
  flagToInsight,
  flagsToInsights,
  notSubscriptionKey,
  savingsLines,
  withoutHiddenSeries,
  type FlagContext,
} from '@/features/spending/spendingInsights';

function makeContext() {
  const actions = {
    showSeries: vi.fn(),
    showTransactions: vi.fn(),
    showMerchant: vi.fn(),
    showCategory: vi.fn(),
  };
  const context: FlagContext = {
    actions,
    seriesById: new Map([
      [STREAM_ID, makeSeries()],
      [CLOUD_ID, makeSeries({ id: CLOUD_ID, merchant: 'Example Cloud Storage', yearlyCost: 99 })],
    ]),
    categoryLabel: (key) => (key === 'dining' ? 'Dining' : String(key)),
  };
  return { actions, context };
}

const text = (value: unknown) => String(value);

describe('flagToInsight', () => {
  afterEach(() => setAmountsHidden(false));

  it('writes a price increase and points at the series', () => {
    const { actions, context } = makeContext();
    const insight = flagToInsight(PRICE_FLAG, context);
    expect(insight.id).toBe(PRICE_FLAG.id);
    expect(insight.kind).toBe('price_increase');
    expect(text(insight.title)).toBe('Example Stream is now $17.99');
    expect(text(insight.sentence)).toBe('It was $14.99 until Nov 12. That is $36 more a year.');
    expect(insight.askAi).toContain('Example Stream');
    insight.action?.onClick?.();
    expect(actions.showSeries).toHaveBeenCalledWith(STREAM_ID);
  });

  it('writes a double charge and filters the list to those charges', () => {
    const { actions, context } = makeContext();
    const insight = flagToInsight(DUPLICATE_FLAG, context);
    expect(text(insight.title)).toBe('Example Cafe: $42.10 charged twice');
    expect(text(insight.sentence)).toContain('On Dec 10 on Example Bank ••1111.');
    insight.action?.onClick?.();
    expect(actions.showTransactions).toHaveBeenCalledWith(
      ['bt_7c1d', 'bt_7c1e'],
      'Example Cafe, possible double charge',
      '2026-12-10',
    );
  });

  it('writes the other known kinds', () => {
    const { actions, context } = makeContext();
    expect(text(flagToInsight(RENEWAL_FLAG, context).title)).toBe('Example Cloud Storage renews in 7 days');

    const bill = flagToInsight(
      makeFlag('bill_above_usual', { amount: 131.4, usualAmount: 96.2, date: '2026-12-05', percentAbove: 36.6, cadence: 'monthly' }),
      context,
    );
    expect(text(bill.title)).toBe('Example Cafe bill is 37% above usual');
    expect(text(bill.sentence)).toBe('$131.40 on Dec 5, against a usual $96.20.');

    const fx = flagToInsight(
      makeFlag('fx_fee', { month: '2026-12', total: 18.4, count: 6, transactionIds: ['a', 'b'] }, { merchant: null, merchantKey: null }),
      context,
    );
    expect(text(fx.title)).toBe('$18.40 in foreign exchange fees');
    expect(text(fx.sentence)).toContain('6 fee lines from your bank in December 2026.');
    fx.action?.onClick?.();
    expect(actions.showTransactions).toHaveBeenCalledWith(['a', 'b'], 'Foreign exchange fees', '2026-12-10');

    const high = flagToInsight(
      makeFlag(
        'category_high',
        { category: 'dining', amount: 420, averageAmount: 300, percentAbove: 40, windowDays: 30, from: '2026-11-15', to: '2026-12-14' },
        { merchant: null, merchantKey: null },
      ),
      context,
    );
    expect(text(high.title)).toBe('Dining is 40% above your usual');
    expect(text(high.sentence)).toBe('$420 in the last 30 days, against an average of $300.');
    high.action?.onClick?.();
    expect(actions.showCategory).toHaveBeenCalledWith('dining', { from: '2026-11-15', to: '2026-12-14' });

    const fresh = flagToInsight(
      makeFlag('new_recurring', { firstChargeDate: '2026-10-02', amount: 8, cadence: 'monthly', yearlyCost: 96 }),
      context,
    );
    expect(text(fresh.sentence)).toBe('$8.00 a month, first charged Oct 2. About $96 a year.');

    const again = flagToInsight(
      makeFlag('charged_after_cancel_plan', {
        plannedAt: '2026-11-01T00:00:00.000Z',
        lastChargeDate: '2026-12-05',
        lastChargeAmount: 17.99,
        chargesSincePlan: 2,
        totalSincePlan: 35.98,
        yearlyCost: null,
      }),
      context,
    );
    expect(text(again.title)).toBe('Example Cafe charged again after you planned to cancel');
    expect(text(again.sentence)).toBe('$17.99 on Dec 5. 2 charges totalling $35.98 since you marked it.');
    // Not about a series on the page: the action falls back to the merchant's purchases.
    again.action?.onClick?.();
    expect(actions.showMerchant).toHaveBeenCalledWith('EXAMPLE CAFE', 'Example Cafe');
  });

  it('renders a rule kind it has never seen with the generic sentence', () => {
    const { context } = makeContext();
    const insight = flagToInsight(makeFlag('loyalty_points_expiring', { amount: 25, somethingNew: { nested: true } }), context);
    expect(insight.kind).toBe('loyalty_points_expiring');
    expect(text(insight.title)).toBe('Loyalty points expiring: Example Cafe');
    expect(text(insight.sentence)).toBe('We noticed this on Dec 10 in Dining. Amount: $25.00.');
    expect(insight.action?.label).toBe('See Example Cafe purchases');
  });

  it('falls back to the generic sentence when a known kind lacks its facts', () => {
    const { context } = makeContext();
    const broken = { ...makeFlag('price_increase', {}), facts: null as unknown as Record<string, unknown> };
    expect(() => flagToInsight(broken, context)).not.toThrow();
    expect(text(flagToInsight(makeFlag('price_increase', { newAmount: 'soon' }), context).title)).toBe(
      'Price increase: Example Cafe',
    );
    const bare = makeFlag('renewal_due', {}, { merchant: null, merchantKey: null, category: null });
    const insight = flagToInsight(bare, context);
    expect(text(insight.title)).toBe('Renewal due');
    expect(insight.action).toBeUndefined();
  });

  it('masks every amount when "hide amounts" is on', () => {
    const { context } = makeContext();
    setAmountsHidden(true);
    const flags = [
      PRICE_FLAG,
      DUPLICATE_FLAG,
      RENEWAL_FLAG,
      makeFlag('bill_above_usual', { amount: 131.4, usualAmount: 96.2, date: '2026-12-05', percentAbove: 36.6 }),
      makeFlag('fx_fee', { month: '2026-12', total: 18.4, count: 6, transactionIds: [] }),
      makeFlag('category_high', { category: 'dining', amount: 420, averageAmount: 300, percentAbove: 40, windowDays: 30 }),
      makeFlag('new_recurring', { firstChargeDate: '2026-10-02', amount: 8, cadence: 'monthly', yearlyCost: 96 }),
      makeFlag('charged_after_cancel_plan', { lastChargeDate: '2026-12-05', lastChargeAmount: 17.99, chargesSincePlan: 2, totalSincePlan: 35.98 }),
      makeFlag('loyalty_points_expiring', { amount: 25 }),
    ];
    for (const insight of flagsToInsights(flags, context)) {
      const words = `${text(insight.title)} ${text(insight.sentence)}`;
      expect(words).toContain('••••');
      expect(words).not.toMatch(/\$\s?\d/);
      expect(words).not.toMatch(/\d+\.\d\d/);
    }
    expect(flagShortLabel(PRICE_FLAG)).toBe('Price up $•••• since Nov 12');
  });

  it('leaves dismissed flags out', () => {
    const { context } = makeContext();
    expect(flagsToInsights([{ ...PRICE_FLAG, dismissed: true }, RENEWAL_FLAG], context).map((i) => i.id)).toEqual([
      RENEWAL_FLAG.id,
    ]);
  });
});

describe('series tags and savings lines', () => {
  it('writes a short tag per kind, and a readable one for unknown kinds', () => {
    expect(flagShortLabel(PRICE_FLAG)).toBe('Price up $3.00 since Nov 12');
    expect(flagShortLabel(RENEWAL_FLAG)).toBe('Renews in 7 days');
    expect(flagShortLabel(makeFlag('bill_above_usual', { amount: 131.4, usualAmount: 96.2 }))).toBe('$35.20 above usual');
    expect(flagShortLabel(makeFlag('seasonal_spike', {}))).toBe('Seasonal spike');
  });

  it('lists where the flagged amount comes from, each series once', () => {
    const { context } = makeContext();
    const lines = savingsLines(
      [
        RENEWAL_FLAG,
        DUPLICATE_FLAG,
        PRICE_FLAG,
        makeFlag('new_recurring', { yearlyCost: 215.88 }, { id: 'again', seriesId: STREAM_ID }),
        makeFlag('fx_fee', { total: 5 }, { id: 'usd', currency: 'USD' }),
      ],
      context.seriesById,
      'CAD',
    );
    expect(lines).toEqual([
      { key: RENEWAL_FLAG.id, label: 'Skip the Example Cloud Storage renewal', amount: 99, per: 'year' },
      { key: DUPLICATE_FLAG.id, label: 'Example Cafe, possible double charge', amount: 42.1, per: 'once' },
      { key: PRICE_FLAG.id, label: 'Example Stream price increase', amount: 36, per: 'year' },
    ]);
  });
});

describe('withoutHiddenSeries', () => {
  it('returns the data untouched when nothing is hidden', () => {
    const data = makeRecurring();
    const result = withoutHiddenSeries(data, ['price_increase:something', 'not_subscription:rec_unknown']);
    expect(result.data).toBe(data);
    expect(result.hidden).toEqual([]);
  });

  it('builds a key the preferences endpoint accepts', () => {
    expect(notSubscriptionKey(CLOUD_ID)).toBe(`not_subscription:${CLOUD_ID}`);
    expect(notSubscriptionKey(CLOUD_ID)).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/);
  });

  it('drops the series, its upcoming charge and its flags, and lowers the flagged totals by its share', () => {
    const data = makeRecurring({
      recurring: makeRecurring().recurring.map((s) =>
        s.id === CLOUD_ID ? { ...s, plannedCancel: { plannedAt: '2026-12-01T00:00:00.000Z' } } : s,
      ),
      savings: { currency: 'CAD', yearly: 135, oneOff: 42.1, plannedCancelYearly: 99, flaggedSeries: 2, otherCurrencies: [] },
    });
    const { data: shown, hidden } = withoutHiddenSeries(data, [notSubscriptionKey(CLOUD_ID)]);
    expect(hidden.map((s) => s.id)).toEqual([CLOUD_ID]);
    expect(shown.recurring.map((s) => s.id)).toEqual([STREAM_ID]);
    expect(shown.upcoming).toEqual([]);
    // The duplicate charge has no series: it stays, with its one-off amount.
    expect(shown.flags.map((f) => f.id)).toEqual([DUPLICATE_FLAG.id, PRICE_FLAG.id]);
    expect(shown.savings).toMatchObject({ yearly: 36, oneOff: 42.1, plannedCancelYearly: 0, flaggedSeries: 1 });
    // The response itself is not changed.
    expect(data.recurring).toHaveLength(2);
    expect(data.savings.yearly).toBe(135);
  });

  it('lists the series the server already left out, without touching its lists or totals', () => {
    const cloud = makeRecurring().recurring.find((s) => s.id === CLOUD_ID);
    const full = makeRecurring();
    const data = makeRecurring({
      recurring: full.recurring.filter((s) => s.id !== CLOUD_ID),
      upcoming: full.upcoming.filter((u) => u.seriesId !== CLOUD_ID),
      flags: full.flags.filter((f) => f.seriesId !== CLOUD_ID),
      hidden: cloud ? [cloud] : [],
    });
    const result = withoutHiddenSeries(data, [notSubscriptionKey(CLOUD_ID)]);
    expect(result.data).toBe(data);
    expect(result.hidden.map((s) => s.id)).toEqual([CLOUD_ID]);
    // Brought back by the user, before the next response: no longer offered as hidden.
    expect(withoutHiddenSeries(data, []).hidden).toEqual([]);
  });

  it('counts a series once when it is both in the list and in hidden', () => {
    const full = makeRecurring();
    const cloud = full.recurring.find((s) => s.id === CLOUD_ID);
    const result = withoutHiddenSeries({ ...full, hidden: cloud ? [cloud] : [] }, [notSubscriptionKey(CLOUD_ID)]);
    expect(result.hidden.map((s) => s.id)).toEqual([CLOUD_ID]);
    expect(result.data.recurring.map((s) => s.id)).toEqual([STREAM_ID]);
  });
});
