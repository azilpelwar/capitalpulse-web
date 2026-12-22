import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InsightListView } from '@/design/InsightList';
import type { Insight } from '@/design/insights';
import { setAmountsHidden } from '@/design/amountVisibility';
import { buildPortfolioFactPack, type PortfolioEntry } from '@/features/insights/portfolioFacts';
import {
  fact,
  factItem,
  formatSmartValue,
  mergeSmartInsights,
  renderSmartText,
  valuesFromFact,
  writtenLabel,
} from '@/features/insights/smartInsights';
import { resetSmartInsightsCache, useSmartInsights } from '@/features/insights/useSmartInsights';
import { buildHoldingsInsights } from '@/features/portfolio/holdingsInsights';
import { buildSpendingFactPack } from '@/features/spending/spendingFactPack';
import type { RecurringResponse, SpendingMonthly } from '@/features/spending/periodContract';
import { getSmartInsights, normalizeSmartInsights, type FactPack, type SmartInsight } from '@/services/smartInsights';

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', () => ({ apiRequest }));

const values = {
  v1: { type: 'money', value: 612.4, currency: 'CAD' },
  v2: { type: 'percent', value: 29.6 },
  v3: { type: 'count', value: 6 },
  v4: { type: 'date', value: '2026-12-05' },
  v5: { type: 'money', value: 14.99, currency: 'USD' },
} as const;

const smart = (over: Partial<SmartInsight> = {}): SmartInsight => ({
  itemId: 'category_high:dining',
  kind: 'category_high',
  itemIds: ['category_high:dining', 'merchant:skip'],
  title: 'Dining is {v2} above your usual',
  body: 'You spent {v1}, and {v3} delivery orders are part of it.',
  step: 'Look at the delivery orders.',
  values: { ...values },
  ...over,
});

const rule = (id: string, kind: string, over: Partial<Insight> = {}): Insight => ({
  id,
  kind,
  title: `Rule ${id}`,
  sentence: 'Rule sentence.',
  icon: 'chart',
  action: { label: 'See it', to: '/spending' },
  askAi: `Ask about ${id}`,
  ...over,
});

afterEach(() => {
  setAmountsHidden(false);
  apiRequest.mockReset();
  resetSmartInsightsCache();
});

describe('renderSmartText', () => {
  it('prints each mark with the app formatters', () => {
    expect(renderSmartText('Spent {v1}, {v2} up, {v3} orders on {v4}, then {v5}.', values, 'CAD')).toBe(
      `Spent ${formatSmartValue(values.v1, 'CAD')}, 30% up, 6 orders on ${formatSmartValue(values.v4, 'CAD')}, then ${formatSmartValue(values.v5, 'CAD')}.`,
    );
    expect(formatSmartValue(values.v1, 'CAD')).toMatch(/612/);
    expect(formatSmartValue(values.v5, 'CAD')).toMatch(/14\.99/);
    expect(formatSmartValue({ type: 'percent', value: 4.5 }, 'CAD')).toBe('4.5%');
    expect(formatSmartValue({ type: 'date', value: '2026-11' }, 'CAD')).toMatch(/2026/);
  });

  it('is null when a mark has no value or is broken', () => {
    expect(renderSmartText('Spent {v9}.', values, 'CAD')).toBeNull();
    expect(renderSmartText('Spent {v1.', values, 'CAD')).toBeNull();
  });

  it('masks amounts while amounts are hidden', () => {
    setAmountsHidden(true);
    const text = renderSmartText('Spent {v1}.', values, 'CAD');
    expect(text).not.toMatch(/612/);
  });
});

describe('mergeSmartInsights', () => {
  const rules = [rule('category_high:dining', 'category_high'), rule('renewal_due:rec_1', 'renewal_due'), rule('fx_fee:2026-12', 'fx_fee')];

  it('returns the rules untouched when there is no AI answer', () => {
    expect(mergeSmartInsights(rules, [], 'CAD')).toEqual(rules);
  });

  it('puts AI insights first, with the id, kind, icon and action of the rule they are about, then the rules left over', () => {
    const merged = mergeSmartInsights(rules, [smart()], 'CAD');
    expect(merged.map((insight) => insight.id)).toEqual(['category_high:dining', 'renewal_due:rec_1', 'fx_fee:2026-12']);
    expect(merged[0]).toMatchObject({
      kind: 'category_high',
      ai: true,
      title: 'Dining is 30% above your usual',
      icon: 'chart',
      action: { label: 'See it', to: '/spending' },
      askAi: 'Ask about category_high:dining',
    });
    expect(String(merged[0]!.sentence)).toMatch(/6 delivery orders are part of it\. Look at the delivery orders\.$/);
    expect(merged[1]!.ai).toBeUndefined();
  });

  it('hides a rule an AI insight draws on, and takes that rule when the main item is background', () => {
    const merged = mergeSmartInsights(
      rules,
      [smart({ itemId: 'spend:months', kind: 'month_total', itemIds: ['spend:months', 'fx_fee:2026-12'] })],
      'CAD',
    );
    expect(merged.map((insight) => insight.id)).toEqual(['fx_fee:2026-12', 'category_high:dining', 'renewal_due:rec_1']);
    expect(merged[0]).toMatchObject({ kind: 'fx_fee', ai: true });
  });

  it('gives an insight about background only its own id and an Ask AI question', () => {
    const merged = mergeSmartInsights(rules, [smart({ itemId: 'spend:months', kind: 'month_total', itemIds: ['spend:months'] })], 'CAD');
    expect(merged[0]).toMatchObject({ id: 'spend:months', kind: 'month_total', icon: 'spark', action: undefined });
    expect(merged[0]!.askAi).toMatch(/^Tell me more about this: Dining is/);
    expect(merged).toHaveLength(4);
  });

  it('skips an AI insight whose marks cannot be printed and a second one about the same rule', () => {
    const merged = mergeSmartInsights(rules, [smart({ title: 'Up {v77}' }), smart(), smart({ title: 'Again {v2}' })], 'CAD');
    expect(merged.filter((insight) => insight.ai)).toHaveLength(1);
    expect(merged).toHaveLength(3);
  });

  it('says when insights were written if they are for earlier numbers', () => {
    const merged = mergeSmartInsights(rules, { insights: [smart()], writtenAt: '2026-12-20T09:14:00' }, 'CAD');
    expect(merged[0]!.aiNote).toBe(writtenLabel('2026-12-20T09:14:00'));
    expect(writtenLabel('2026-12-20T09:14:00', new Date('2026-12-20T18:00:00'))).toMatch(/9:14/);
    expect(writtenLabel('2026-12-20T09:14:00', new Date('2026-12-22T18:00:00'))).toMatch(/20/);
    expect(mergeSmartInsights(rules, { insights: [smart()], writtenAt: null }, 'CAD')[0]!.aiNote).toBeUndefined();
    render(
      <MemoryRouter>
        <InsightListView insights={merged} dismissed={[]} muted={[]} onDismiss={() => undefined} onMute={() => undefined} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('insight-ai-mark').textContent).toContain(merged[0]!.aiNote);
  });

  it('shows the AI mark, and dismiss and mute act on the rule id and kind', () => {
    const onDismiss = vi.fn();
    const onMute = vi.fn();
    render(
      <MemoryRouter>
        <InsightListView insights={mergeSmartInsights(rules, [smart()], 'CAD')} dismissed={[]} muted={[]} onDismiss={onDismiss} onMute={onMute} />
      </MemoryRouter>,
    );
    expect(screen.getAllByTestId('insight-ai-mark')).toHaveLength(1);
    act(() => screen.getAllByRole('button', { name: 'Dismiss' })[0]!.click());
    expect(onDismiss).toHaveBeenCalledWith('category_high:dining');
  });

  it('a dismissed or muted rule stays hidden in its AI wording', () => {
    const merged = mergeSmartInsights(rules, [smart()], 'CAD');
    const { container } = render(
      <MemoryRouter>
        <InsightListView insights={merged} dismissed={['category_high:dining']} muted={['fx_fee']} onDismiss={() => undefined} onMute={() => undefined} />
      </MemoryRouter>,
    );
    expect(container.querySelectorAll('article')).toHaveLength(1);
    expect(screen.queryByTestId('insight-ai-mark')).toBeNull();
  });
});

describe('valuesFromFact', () => {
  it('types fields by shape and name, and leaves ids out', () => {
    const list = valuesFromFact(
      {
        id: 'x',
        kind: 'price_increase',
        oldAmount: 10,
        newAmount: 12.999,
        percentAbove: 29.64,
        daysUntil: 3,
        since: '2026-11-05',
        dates: ['2026-12-01', '2026-12-01', '2026-12-02'],
        transactionIds: ['t1', 't2'],
        merchantKey: 'netflix',
        cardLabel: 'Visa 1234',
        accounts: ['TFSA', 'RRSP'],
        syncFailed: false,
        nothing: null,
      },
      'CAD',
    ).filter((value) => value !== null);
    expect(list).toEqual([
      { label: 'old amount', type: 'money', value: 10, currency: 'CAD' },
      { label: 'new amount', type: 'money', value: 13, currency: 'CAD' },
      { label: 'percent above', type: 'percent', value: 29.6 },
      { label: 'days until', type: 'count', value: 3, volatile: true },
      { label: 'since', type: 'date', value: '2026-11-05' },
      { label: 'dates', type: 'date', value: '2026-12-01' },
      { label: 'dates', type: 'date', value: '2026-12-02' },
      { label: 'card label', type: 'text', value: 'Visa 1234' },
      { label: 'accounts', type: 'text', value: 'TFSA, RRSP' },
    ]);
  });

  it('a rule kind added later still reaches the model', () => {
    const item = factItem('weekend_spike:2026-12', 'weekend_spike', 'weekend spike', valuesFromFact({ weekendTotal: 240, sharePercent: 61 }, 'INR'), true);
    expect(item.values).toEqual([
      { label: 'weekend total', type: 'money', value: 240, currency: 'INR' },
      { label: 'share percent', type: 'percent', value: 61 },
    ]);
    expect(fact.money('x', null, 'CAD')).toBeNull();
    expect(fact.date('x', 'soon')).toBeNull();
  });
});

describe('fact packs', () => {
  const entry = (key: string, value: number, over: Partial<PortfolioEntry> = {}): PortfolioEntry => ({
    key,
    title: key,
    name: `${key} Inc.`,
    currency: 'USD',
    value,
    share: 0,
    gain: 10,
    gainPercent: 5,
    dayChange: 1,
    dayPercent: 0.5,
    sector: 'Technology',
    accounts: ['Broker'],
    ...over,
  });

  it('portfolio: rules as flagged items, then totals, largest holdings, sectors and currencies', () => {
    const entries = [entry('AAA', 600, { share: 60, units: 12.5 }), entry('BBB', 300, { share: 30, sector: 'Energy', currency: 'CAD' }), entry('CCC', 100, { share: 10, sector: null, gain: null, gainPercent: null })];
    const pack = buildPortfolioFactPack({
      page: 'overview',
      currency: 'CAD',
      ruleFacts: [{ id: 'holding_concentration:AAA:60', kind: 'holding_concentration', symbol: 'AAA', share: 60, value: 600, topCount: 5 } as { id: string; kind: string }],
      entries,
    })!;
    expect(pack).toMatchObject({ page: 'overview', topic: 'investments', currency: 'CAD' });
    expect(pack.items[0]).toMatchObject({ id: 'holding_concentration:AAA:60', flagged: true, volatile: true });
    // What prices move is marked; which securities, how many units and where they are held is not.
    const holding = pack.items.find((item) => item.id === 'holding:AAA')!;
    expect(holding.volatile).toBeUndefined();
    expect(holding.values.filter((value) => !value.volatile).map((value) => value.label)).toEqual(['name', 'full name', 'units held', 'sector', 'held in currency', 'accounts it is held in']);
    expect(pack.items.find((item) => item.id === 'sector:Technology')!.values.filter((value) => !value.volatile).map((value) => value.label)).toEqual(['sector', 'holdings']);
    expect(pack.items[0]!.values).toContainEqual({ label: 'share', type: 'percent', value: 60 });
    expect(pack.items[0]!.values).toContainEqual({ label: 'top count', type: 'count', value: 5 });
    expect(pack.items.map((item) => item.id)).toEqual([
      'holding_concentration:AAA:60',
      'portfolio:total',
      'holding:AAA',
      'holding:BBB',
      'holding:CCC',
      'sector:Technology',
      'sector:Energy',
      'currency:USD',
      'currency:CAD',
    ]);
    expect(pack.items.every((item) => /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(item.id) && /^[a-z][a-z0-9_]*$/.test(item.kind))).toBe(true);
    // Same data in another order: the same pack, so the server does not write again.
    const again = buildPortfolioFactPack({ page: 'overview', currency: 'CAD', ruleFacts: [], entries: [...entries].reverse() })!;
    expect(again.items.map((item) => item.id)).toEqual(pack.items.slice(1).map((item) => item.id));
    expect(buildPortfolioFactPack({ page: 'overview', currency: 'CAD', ruleFacts: [], entries: [] })).toBeNull();
    expect(buildHoldingsInsights([], 'CAD')).toEqual([]);
  });

  it('spending: flags, months, categories and recurring charges, with category labels instead of keys', () => {
    const recurring = {
      currency: 'CAD',
      flags: [
        { id: 'category_high:dining:2026-12', kind: 'category_high', date: '2026-12-20', currency: 'CAD', seriesId: null, merchantKey: null, merchant: null, category: 'c_eating_out', facts: { category: 'c_eating_out', amount: 612, averageAmount: 472, percentAbove: 29.6, windowDays: 30 }, dismissed: false },
        { id: 'gone:1', kind: 'fx_fee', date: '2026-12-01', currency: 'CAD', seriesId: null, merchantKey: null, merchant: null, category: null, facts: { total: 4 }, dismissed: true },
      ],
      recurring: [
        { id: 'rec_1', merchantKey: 'netflix', merchant: 'Netflix', category: 'entertainment', currency: 'CAD', cadence: 'monthly', amountType: 'fixed', typicalAmount: 20.99, monthlyEquivalent: 20.99, yearlyCost: 251.88, firstChargeDate: '2025-01-05', chargeCount: 12, lastCharge: { id: 't', date: '2026-12-05', amount: 20.99 }, expectedNextDate: '2027-01-05', status: 'active', cardLabel: 'Card', recentCharges: [], plannedCancel: null },
      ],
      upcoming: [],
      savings: { currency: 'CAD', yearly: 120, oneOff: 0, plannedCancelYearly: 0, flaggedSeries: 1, otherCurrencies: [] },
      muted: [],
      customCategories: [],
      generatedAt: '', timezone: 'UTC', since: '2025-12-01',
    } as unknown as RecurringResponse;
    const monthly: SpendingMonthly = {
      currency: 'CAD', generatedAt: '', timezone: 'UTC',
      months: ['2026-10', '2026-11', '2026-12'], averagedMonths: 2, totals: [2000, 2200, 1500], monthlyAverage: 2100,
      categories: [{ category: 'c_eating_out', totals: [400, 480, 612], counts: [10, 12, 15], monthlyAverage: 440 }],
      customCategories: [],
    };
    const label = (category: string | null | undefined) => (category === 'c_eating_out' ? 'Eating out' : String(category));
    const pack = buildSpendingFactPack({ recurring, monthly, thisMonth: null, categoryLabel: label })!;
    expect(pack).toMatchObject({ page: 'spending', topic: 'spending', currency: 'CAD' });
    expect(pack.items.map((item) => item.id)).toEqual([
      'category_high:dining:2026-12',
      'spend:months',
      'spend_category:c_eating_out',
      'recurring:all',
      'recurring:rec_1',
    ]);
    const flag = pack.items[0]!;
    expect(flag.values).toContainEqual({ label: 'category', type: 'text', value: 'Eating out' });
    expect(flag.values).toContainEqual({ label: 'window days', type: 'count', value: 30 });
    expect(JSON.stringify(flag.values)).not.toContain('c_eating_out');
    expect(pack.items[1]!.values).toContainEqual({ label: 'average finished month', type: 'money', value: 2100, currency: 'CAD' });
    expect(buildSpendingFactPack({ recurring: null, monthly: null, thisMonth: null, categoryLabel: label })).toBeNull();
  });
});

describe('service and hook', () => {
  const pack: FactPack = {
    page: 'overview',
    topic: 'investments',
    currency: 'CAD',
    items: [factItem('a:1', 'a', 'a', [fact.money('value', 5, 'CAD')], true), factItem('b:1', 'b', 'b', [])],
  };
  const answer = { status: 'ready', generatedAt: '2026-12-22T10:00:00.000Z', insights: [smart({ itemId: 'a:1', itemIds: ['a:1'] })] };

  beforeEach(() => resetSmartInsightsCache());

  it('normalizes the answer and treats anything odd as no insights', () => {
    expect(normalizeSmartInsights(answer).insights).toHaveLength(1);
    expect(normalizeSmartInsights({ status: 'none', insights: answer.insights }).insights).toEqual([]);
    expect(normalizeSmartInsights({ status: 'ready', insights: [{ title: 'no item' }, null, 'x'] }).insights).toEqual([]);
    expect(normalizeSmartInsights(undefined)).toMatchObject({ status: 'none', insights: [] });
  });

  it('posts the pack, and a failure is "no insights", not an error', async () => {
    apiRequest.mockResolvedValueOnce(answer);
    expect((await getSmartInsights(pack)).insights).toHaveLength(1);
    expect(apiRequest).toHaveBeenCalledWith('/insights/smart', expect.objectContaining({ method: 'POST', body: pack }));
    apiRequest.mockRejectedValueOnce(new Error('offline'));
    expect(await getSmartInsights(pack)).toMatchObject({ status: 'none', insights: [] });
    apiRequest.mockResolvedValueOnce({ ...answer, status: 'stale', refreshDue: true });
    expect(await getSmartInsights(pack, { savedOnly: true })).toMatchObject({ status: 'stale', refreshDue: true });
  });

  it('asks for the saved insights once per set of facts, keeps the last answer of the page, and does not ask for a single fact', async () => {
    apiRequest.mockResolvedValue(answer);
    const { result, rerender } = renderHook(({ p }: { p: FactPack | null }) => useSmartInsights('overview', p), { initialProps: { p: pack as FactPack | null } });
    expect(result.current.insights).toEqual([]);
    await waitFor(() => expect(result.current.insights).toHaveLength(1));
    expect(result.current.writtenAt).toBeNull();
    rerender({ p: { ...pack, items: [...pack.items] } });
    rerender({ p: null });
    expect(result.current.insights).toHaveLength(1);
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(apiRequest).toHaveBeenCalledWith('/insights/smart', expect.objectContaining({ body: { ...pack, savedOnly: true } }));

    const single = renderHook(() => useSmartInsights('holdings', { ...pack, page: 'holdings', items: [pack.items[0]!] }));
    expect(single.result.current.insights).toEqual([]);
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('shows the saved insights at once, then swaps in new ones when the server says they are due', async () => {
    let finish: (value: unknown) => void = () => undefined;
    apiRequest
      .mockResolvedValueOnce({ status: 'stale', generatedAt: '2026-12-22T08:00:00.000Z', refreshDue: true, insights: [smart({ itemId: 'a:1', itemIds: ['a:1'], title: 'Saved' })] })
      .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useSmartInsights('overview', pack));
    await waitFor(() => expect(result.current.insights[0]?.title).toBe('Saved'));
    // Written for earlier numbers: the page is told when.
    expect(result.current.writtenAt).toBe('2026-12-22T08:00:00.000Z');
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));
    expect(apiRequest).toHaveBeenLastCalledWith('/insights/smart', expect.objectContaining({ body: pack }));
    await act(async () => finish({ status: 'ready', generatedAt: '2026-12-22T11:00:00.000Z', insights: [smart({ itemId: 'a:1', itemIds: ['a:1'], title: 'New' })] }));
    await waitFor(() => expect(result.current.insights[0]?.title).toBe('New'));
    expect(result.current.writtenAt).toBeNull();
  });

  it('keeps the saved insights when the refresh brings nothing', async () => {
    apiRequest
      .mockResolvedValueOnce({ status: 'stale', generatedAt: '2026-12-22T08:00:00.000Z', refreshDue: true, insights: [smart({ itemId: 'a:1', itemIds: ['a:1'], title: 'Saved' })] })
      .mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useSmartInsights('overview', pack));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.insights[0]?.title).toBe('Saved'));
  });
});
