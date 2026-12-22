import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { setAmountsHidden } from '@/design/amountVisibility';
import { buildRows } from '@/features/portfolio/holdingsModel';
import { buildHoldingsInsights, insightId } from '@/features/portfolio/holdingsInsights';
import { holdingsInsightCards } from '@/features/portfolio/holdingsInsightCards';
import { SAMPLE, makeHolding, testConvert } from '@/features/portfolio/holdingsTestData';

const rows = buildRows(SAMPLE, 'CAD', testConvert);

afterEach(() => setAmountsHidden(false));

describe('buildHoldingsInsights', () => {
  it('finds the rule-based facts with stable ids and kinds', () => {
    const facts = buildHoldingsInsights(rows, 'CAD');
    expect(facts.map((fact) => [fact.kind, fact.id])).toEqual([
      ['holdings_multi_account', 'holdings_multi_account:AAA'],
      ['holdings_below_cost', 'holdings_below_cost:BBB'],
      ['holdings_concentration', 'holdings_concentration:AAA'],
      ['holdings_unclassified', 'holdings_unclassified:1'],
    ]);
    // Same data, same ids (what "Dismiss" relies on).
    expect(buildHoldingsInsights(rows, 'CAD').map((f) => f.id)).toEqual(facts.map((f) => f.id));
  });

  it('adds up a symbol across accounts', () => {
    const multi = buildHoldingsInsights(rows, 'CAD').find((fact) => fact.kind === 'holdings_multi_account');
    expect(multi).toMatchObject({ symbol: 'AAA', accounts: ['North Broker · TFSA', 'South Broker'], valueBase: 5000 });
  });

  it('flags a dominant foreign currency but never the display currency', () => {
    expect(buildHoldingsInsights(rows, 'USD').find((fact) => fact.kind === 'holdings_currency_exposure')).toMatchObject({
      currency: 'CAD',
      id: 'holdings_currency_exposure:CAD',
    });
    expect(buildHoldingsInsights(rows, 'CAD').some((fact) => fact.kind === 'holdings_currency_exposure')).toBe(false);
  });

  it('says nothing about sectors when no holding has one, and nothing at all for no holdings', () => {
    const plain = buildRows([makeHolding({ symbol: 'X' }), makeHolding({ symbol: 'Y' })], 'CAD', testConvert);
    expect(buildHoldingsInsights(plain, 'CAD').map((fact) => fact.kind)).toEqual(['holdings_concentration']);
    expect(buildHoldingsInsights([], 'CAD')).toEqual([]);
  });

  it('keeps ids inside what the preferences endpoint accepts', () => {
    const id = insightId('holdings_below_cost', 'M&M', 'BRK B', 'X'.repeat(300));
    expect(id).toMatch(/^[A-Za-z0-9_.:-]+$/);
    expect(id.length).toBeLessThanOrEqual(160);
  });
});

describe('holdingsInsightCards', () => {
  const usdRows = buildRows(SAMPLE, 'USD', testConvert);
  const cards = () => holdingsInsightCards(buildHoldingsInsights(usdRows, 'USD'), { currency: 'USD', onShow: vi.fn() });

  it('writes one sentence per fact, with amounts', () => {
    render(<>{cards().map((card) => <p key={card.id}>{card.title} {card.sentence}</p>)}</>);
    expect(screen.getByText(/You hold AAA in 2 accounts/)).toHaveTextContent('Together it is worth $4,000, 58.8% of everything.');
    expect(screen.getByText(/BBB is more than 10% below cost/)).toHaveTextContent('Down 20.0%. That is $200 under what you paid.');
    expect(screen.getByText(/1 holding has no sector yet/)).toHaveTextContent('$2,000');
  });

  it('masks every amount when amounts are hidden, and keeps percentages', () => {
    setAmountsHidden(true);
    const { container } = render(<>{cards().map((card) => <p key={card.id}>{card.title} {card.sentence}</p>)}</>);
    const text = container.textContent ?? '';
    expect(text).toContain('$••••');
    expect(text).not.toMatch(/\$\d/);
    expect(text).not.toContain('4,000');
    expect(text).toContain('58.8%');
  });

  it('carries the action that narrows the page', () => {
    const onShow = vi.fn();
    const list = holdingsInsightCards(buildHoldingsInsights(rows, 'CAD'), { currency: 'CAD', onShow });
    list.find((card) => card.kind === 'holdings_below_cost')?.action?.onClick?.();
    expect(onShow).toHaveBeenCalledWith({ look: 'down10' });
    expect(list.every((card) => card.id && card.kind)).toBe(true);
  });
});
