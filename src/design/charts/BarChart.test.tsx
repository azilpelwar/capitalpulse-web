import { afterEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { BarChart, type BarDatum } from '@/design/charts/BarChart';
import { labelStep, niceCeil } from '@/design/charts/barScale';
import { formatChartMoney } from '@/design/charts/chartTheme';
import { setAmountsHidden } from '@/design/amountVisibility';

const MONTHS: BarDatum[] = [
  { key: '2026-10', label: 'Oct', title: 'October 2026', value: 1800, compare: 1500 },
  { key: '2026-11', label: 'Nov', title: 'November 2026', value: 2400, compare: 2100 },
  { key: '2026-12', label: 'Dec', title: 'December 2026', value: 900, compare: null },
];

const money = (value: number) => formatChartMoney(value, 'CAD');

const renderChart = (props: Partial<Parameters<typeof BarChart>[0]> = {}) =>
  render(
    <BarChart
      ariaLabel="Spending by month"
      data={MONTHS}
      formatValue={money}
      seriesLabel="This year"
      compareLabel="Last year"
      width={320}
      {...props}
    />,
  );

afterEach(() => setAmountsHidden(false));

describe('BarChart', () => {
  it('renders a named, focusable bar per datum with its values', () => {
    renderChart();
    const plot = screen.getByRole('group', { name: 'Spending by month' });
    expect(within(plot).getAllByRole('button')).toHaveLength(3);
    expect(
      screen.getByRole('button', { name: 'November 2026: CA$2,400, Last year: CA$2,100' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'December 2026: CA$900.00' })).toBeInTheDocument();
  });

  it('scales bars to a tidy axis maximum', () => {
    const { container } = renderChart();
    const axis = container.querySelector('[data-axis="y"]');
    expect(axis).toHaveTextContent('CA$2,500');
    expect(axis).toHaveTextContent('CA$1,250');
    const november = container.querySelector('[data-bar="2026-11"] [data-series="value"]') as HTMLElement;
    expect(parseFloat(november.style.height)).toBeCloseTo(96, 5);
  });

  it('draws the comparison series and a legend only when there is one', () => {
    const { container, unmount } = renderChart();
    expect(container.querySelectorAll('[data-series="compare"]')).toHaveLength(2);
    expect(screen.getByText('Last year')).toBeInTheDocument();
    unmount();
    const plain = renderChart({ data: MONTHS.map((month) => ({ key: month.key, label: month.label, value: month.value })) });
    expect(plain.container.querySelectorAll('[data-series="compare"]')).toHaveLength(0);
    expect(screen.queryByText('Last year')).toBeNull();
  });

  it('shows a tooltip on hover, focus and tap', () => {
    renderChart();
    const bar = screen.getByRole('button', { name: /October 2026/ });
    fireEvent.mouseEnter(bar);
    expect(screen.getByRole('tooltip')).toHaveTextContent('October 2026');
    expect(screen.getByRole('tooltip')).toHaveTextContent('This year: CA$1,800');
    expect(screen.getByRole('tooltip')).toHaveTextContent('Last year: CA$1,500');
    fireEvent.mouseLeave(bar);
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.focus(bar);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.keyDown(bar, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /December 2026/ }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('December 2026');
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('masks the axis, the tooltip and the bar names when amounts are hidden', () => {
    setAmountsHidden(true);
    const { container } = renderChart();
    expect(container.querySelector('[data-axis="y"]')?.textContent).not.toMatch(/\d/);
    const bar = screen.getByRole('button', { name: /October 2026/ });
    expect(bar).toHaveAccessibleName('October 2026: CA$••••, Last year: CA$••••');
    fireEvent.mouseEnter(bar);
    expect(screen.getByRole('tooltip')).toHaveTextContent('This year: CA$••••');
  });

  it('re-masks by itself when amounts are hidden after it rendered', () => {
    const { container } = renderChart();
    expect(container.querySelector('[data-axis="y"]')).toHaveTextContent('CA$2,500');
    act(() => setAmountsHidden(true));
    expect(container.querySelector('[data-axis="y"]')?.textContent).not.toMatch(/\d/);
  });

  it('copes with an empty series and with negative values', () => {
    const { container, unmount } = renderChart({ data: [] });
    expect(container.querySelectorAll('[data-bar]')).toHaveLength(0);
    unmount();
    const negative = renderChart({ data: [{ key: 'a', label: 'A', value: -50 }] });
    const bar = negative.container.querySelector('[data-series="value"]') as HTMLElement;
    expect(bar.style.height).toBe('0%');
  });
});

describe('bar chart helpers', () => {
  it('rounds the axis maximum up to a tidy number', () => {
    expect(niceCeil(2400)).toBe(2500);
    expect(niceCeil(87)).toBe(100);
    expect(niceCeil(1.3)).toBe(2);
    expect(niceCeil(0)).toBe(0);
  });

  it('thins x labels to what fits', () => {
    expect(labelStep(12, 600)).toBe(1);
    expect(labelStep(31, 300)).toBe(6);
    expect(labelStep(31, 0)).toBe(6);
    expect(labelStep(0, 300)).toBe(1);
  });
});
