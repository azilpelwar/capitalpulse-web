import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { InsightListView } from '@/design/InsightList';
import { setAmountsHidden } from '@/design/amountVisibility';
import { describePortfolioInsight, holdingsHref } from '@/features/overview/overviewInsights';
import type { PortfolioInsightFact } from '@/features/overview/portfolioInsights';

const FACTS: PortfolioInsightFact[] = [
  { id: 'prices_stale:2026-12-18', kind: 'prices_stale', staleCount: 2, syncFailed: false, pricesAsOf: '2026-12-18' },
  { id: 'holding_concentration:AAA_CAD:20', kind: 'holding_concentration', symbol: 'AAA', name: 'Triple A', share: 22.4, value: 34990, topCount: 5, topShare: 41.2 },
  { id: 'top_concentration:5:50', kind: 'top_concentration', topCount: 5, topShare: 54, largestSymbol: 'AAA', largestShare: 12.34 },
  { id: 'sector_concentration:New_Sector:40', kind: 'sector_concentration', sector: 'New Sector', share: 41, value: 81234, holdingsCount: 6 },
  { id: 'currency_exposure:XYZ:50', kind: 'currency_exposure', currency: 'XYZ', share: 58, value: 180000, onePercentMove: 1800, displayCurrency: 'CAD' },
  { id: 'holdings_underwater:4', kind: 'holdings_underwater', count: 4, shortfall: 2960, thresholdPercent: 10, onlySymbol: null },
  { id: 'big_mover:AAA_CAD:2026-12-21', kind: 'big_mover', symbol: 'AAA', name: 'Triple A', percent: -4.25, amount: -1487, value: 33503 },
  { id: 'sector_unclassified:10', kind: 'sector_unclassified', share: 12.5, value: 39060, count: 3 },
];

function renderAll() {
  const insights = FACTS.map((fact) => describePortfolioInsight(fact, 'CAD'));
  return render(
    <MemoryRouter>
      <InsightListView insights={insights} dismissed={[]} muted={[]} onDismiss={() => {}} onMute={() => {}} />
    </MemoryRouter>,
  );
}

describe('describePortfolioInsight', () => {
  afterEach(() => setAmountsHidden(false));

  it('writes a title, a sentence, an action and an Ask AI question for every kind', () => {
    for (const fact of FACTS) {
      const insight = describePortfolioInsight(fact, 'CAD');
      expect(insight.id).toBe(fact.id);
      expect(insight.kind).toBe(fact.kind);
      expect(insight.title).toBeTruthy();
      expect(insight.sentence).toBeTruthy();
      expect(insight.action?.to).toMatch(/^\/(portfolio|connections)/);
      expect(insight.askAi).toBeTruthy();
    }
  });

  it('fills the sentences from the numbers', () => {
    renderAll();
    expect(screen.getByText('AAA is 22% of your investments')).toBeInTheDocument();
    expect(screen.getByText('It is worth C$34,990. Your 5 largest holdings together are 41%.')).toBeInTheDocument();
    expect(screen.getByText('Together they are C$2,960 below what you paid.')).toBeInTheDocument();
    expect(screen.getByText('A 1% move in XYZ against CAD changes your total by about C$1,800.')).toBeInTheDocument();
    expect(screen.getByText('AAA is down 4.3% today')).toBeInTheDocument();
    expect(screen.getByText('That is −C$1,487 (−4.3%) on a holding worth C$33,503.')).toBeInTheDocument();
    expect(screen.getByText('Prices are out of date for 2 holdings')).toBeInTheDocument();
  });

  it('links each action to Holdings filtered to the rows it is about', () => {
    renderAll();
    expect(screen.getAllByRole('link', { name: 'See AAA' })[0]).toHaveAttribute('href', '/portfolio?q=AAA');
    expect(screen.getByRole('link', { name: 'See New Sector holdings' })).toHaveAttribute('href', '/portfolio?sector=New+Sector');
    expect(screen.getByRole('link', { name: 'See XYZ holdings' })).toHaveAttribute('href', '/portfolio?currency=XYZ');
    expect(screen.getByRole('link', { name: 'Review them' })).toHaveAttribute('href', '/portfolio?sort=gain-asc');
    expect(screen.getByRole('link', { name: 'Check connections' })).toHaveAttribute('href', '/connections');
    expect(holdingsHref()).toBe('/portfolio');
  });

  it('masks every amount when amounts are hidden, and keeps percentages', () => {
    setAmountsHidden(true);
    const { container } = renderAll();
    const text = container.textContent ?? '';
    for (const amount of ['34,990', '81,234', '1,800', '2,960', '1,487', '33,503', '39,060']) {
      expect(text).not.toContain(amount);
    }
    expect(text).toContain('It is worth C$••••.');
    expect(text).toContain('That is −C$•••• (−4.3%) on a holding worth C$••••.');
    expect(text).toContain('AAA is 22% of your investments');
  });

  it('never puts an amount in the Ask AI question (it travels in the URL)', () => {
    for (const fact of FACTS) {
      expect(describePortfolioInsight(fact, 'CAD').askAi).not.toMatch(/\$|\d{4,}/);
    }
  });
});
