import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Treemap, type TreemapItem } from '@/design/charts/Treemap';
import { setAmountsHidden } from '@/design/amountVisibility';
import { formatCurrency } from '@/utils/formatters';

function items(): TreemapItem[] {
  return [
    { id: 'a', value: 600, label: 'Alpha Corp', sublabel: formatCurrency(60000, 'CAD'), tone: { kind: 'change', percent: 4.2 } },
    { id: 'b', value: 300, label: 'Beta Fund', sublabel: '-0.4%', tone: { kind: 'change', percent: -0.4 }, logoUrl: null },
    { id: 'c', value: 95, label: 'Gamma Ltd', sublabel: '+1.5%', tone: { kind: 'data', slot: 3 }, tooltip: 'Sector: Energy' },
    { id: 'd', value: 5, label: 'Tiny Holding', sublabel: '0.5%' },
    { id: 'e', value: 0, label: 'Zero', sublabel: 'nothing' },
  ];
}

const renderMap = (props: Partial<Parameters<typeof Treemap>[0]> = {}) =>
  render(<Treemap ariaLabel="Holdings by value" items={items()} width={600} height={300} {...props} />);

afterEach(() => setAmountsHidden(false));

describe('Treemap', () => {
  it('renders one focusable, named tile per item with a positive value', () => {
    renderMap();
    const group = screen.getByRole('group', { name: 'Holdings by value' });
    const tiles = within(group).getAllByRole('button');
    expect(tiles).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Alpha Corp, C$60,000.00' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Zero/ })).toBeNull();
  });

  it('sizes tiles by value', () => {
    renderMap();
    const area = (name: RegExp) => {
      const style = screen.getByRole('button', { name }).style;
      return parseFloat(style.width) * parseFloat(style.height);
    };
    expect(area(/Alpha Corp/)).toBeGreaterThan(area(/Beta Fund/));
    expect(area(/Beta Fund/)).toBeGreaterThan(area(/Gamma Ltd/));
  });

  it('hides the printed label when a tile is too small, but keeps its accessible name', () => {
    renderMap();
    const tiny = screen.getByRole('button', { name: 'Tiny Holding, 0.5%' });
    expect(within(tiny).queryByText('Tiny Holding')).toBeNull();
    const big = screen.getByRole('button', { name: /Alpha Corp/ });
    expect(within(big).getByText('Alpha Corp')).toBeInTheDocument();
  });

  it('never cuts the label of a small tile: whole, smaller, on two lines, or left to the tooltip', () => {
    // Four equal tiles of about 60 x 60 (no canvas here: widths are estimated from the length).
    const small: TreemapItem[] = [
      { id: 'fits', value: 1, label: 'AB', sublabel: '25.0% · +1.2%', sublabelShort: '25.0%' },
      { id: 'smaller', value: 1, label: 'ABCDEF', sublabel: '25.0%' },
      { id: 'wrapped', value: 1, label: 'ABCDEFGHIJ', sublabel: '25.0%' },
      { id: 'none', value: 1, label: 'A very long security name indeed', sublabel: '25.0%' },
    ];
    const { container } = render(<Treemap ariaLabel="Small" items={small} width={120} height={120} />);
    const tile = (id: string) => container.querySelector(`[data-tile="${id}"]`) as HTMLElement;
    expect(within(tile('fits')).getByText('AB')).toHaveClass('truncate');
    // The long second line gives way to its short form instead of being cut.
    expect(within(tile('fits')).getByText('25.0%')).toBeInTheDocument();
    expect(within(tile('fits')).queryByText('25.0% · +1.2%')).toBeNull();
    expect(within(tile('smaller')).getByText('ABCDEF')).toHaveClass('whitespace-nowrap', 'text-[10px]');
    // Two balanced lines.
    expect(tile('wrapped').querySelector('span')?.innerHTML).toBe('ABCDE<br>FGHIJ');
    expect(within(tile('none')).queryByText(/A very long/)).toBeNull();
    // The tooltip still names it.
    fireEvent.focus(tile('none'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('A very long security name indeed');
  });

  it('colours tiles by tone: gain / loss intensity, data colour, or neutral', () => {
    renderMap();
    const bg = (name: RegExp) => screen.getByRole('button', { name }).getAttribute('style') ?? '';
    expect(bg(/Alpha Corp/)).toContain('var(--cp-gain) 54%');
    expect(bg(/Beta Fund/)).toContain('var(--cp-loss) 18%');
    expect(bg(/Gamma Ltd/)).toContain('var(--cp-data-3)');
    expect(bg(/Tiny Holding/)).toContain('var(--cp-canvas)');
  });

  it('shows a tooltip on hover and hides it on leave', () => {
    renderMap();
    const tile = screen.getByRole('button', { name: /Gamma Ltd/ });
    fireEvent.mouseEnter(tile);
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('Gamma Ltd');
    expect(tip).toHaveTextContent('Sector: Energy');
    expect(tile).toHaveAttribute('aria-describedby', tip.id);
    fireEvent.mouseLeave(tile);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows the tooltip on keyboard focus and closes it with Escape', () => {
    renderMap();
    const tile = screen.getByRole('button', { name: /Tiny Holding/ });
    fireEvent.focus(tile);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Tiny Holding');
    fireEvent.keyDown(tile, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows the tooltip on tap, reports the selection, and closes on a tap outside', () => {
    const onSelect = vi.fn();
    renderMap({ onSelect });
    fireEvent.click(screen.getByRole('button', { name: /Beta Fund/ }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Beta Fund');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('prints masked amounts when amounts are hidden', () => {
    setAmountsHidden(true);
    renderMap();
    const tile = screen.getByRole('button', { name: /Alpha Corp/ });
    expect(tile).toHaveAccessibleName('Alpha Corp, C$••••');
    expect(within(tile).getByText('C$••••')).toBeInTheDocument();
  });

  it('renders nothing but the frame for an empty list', () => {
    renderMap({ items: [] });
    expect(within(screen.getByRole('group')).queryAllByRole('button')).toHaveLength(0);
  });
});
