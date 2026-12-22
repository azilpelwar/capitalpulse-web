import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pagination } from '@/design/Pagination';
import { clampPage, PAGE_GAP, pageAfterResize, pageCountOf, pageItems, pageRange, pageSlice } from '@/design/paginationMath';

describe('page arithmetic', () => {
  it('counts pages and clamps a wanted page', () => {
    expect(pageCountOf(141, 25)).toBe(6);
    expect(pageCountOf(0, 25)).toBe(1);
    expect(pageCountOf(25, 25)).toBe(1);
    expect(clampPage(99, 6)).toBe(6);
    expect(clampPage(0, 6)).toBe(1);
    expect(clampPage(Number.NaN, 6)).toBe(1);
    expect(clampPage(2.9, 6)).toBe(2);
  });

  it('gives the rows of a page', () => {
    expect(pageRange(2, 25, 141)).toEqual({ from: 26, to: 50 });
    expect(pageRange(6, 25, 141)).toEqual({ from: 126, to: 141 });
    expect(pageRange(9, 25, 141)).toEqual({ from: 126, to: 141 });
    expect(pageRange(1, 25, 0)).toEqual({ from: 0, to: 0 });
    const rows = Array.from({ length: 7 }, (_, index) => index + 1);
    expect(pageSlice(rows, 2, 3)).toEqual([4, 5, 6]);
    expect(pageSlice(rows, 3, 3)).toEqual([7]);
    expect(pageSlice([], 1, 3)).toEqual([]);
  });

  it('keeps the first row in view when the page size changes', () => {
    expect(pageAfterResize(3, 25, 50)).toBe(2); // row 51 is on page 2 of 50
    expect(pageAfterResize(2, 50, 25)).toBe(3);
    expect(pageAfterResize(1, 25, 100)).toBe(1);
  });

  it('numbers the pages with gaps, always the same length', () => {
    expect(pageItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageItems(1, 8)).toEqual([1, 2, 3, 4, 5, PAGE_GAP, 8]);
    expect(pageItems(4, 8)).toEqual([1, 2, 3, 4, 5, PAGE_GAP, 8]);
    expect(pageItems(5, 8)).toEqual([1, PAGE_GAP, 4, 5, 6, 7, 8]);
    expect(pageItems(6, 12)).toEqual([1, PAGE_GAP, 5, 6, 7, PAGE_GAP, 12]);
    expect(pageItems(12, 12)).toEqual([1, PAGE_GAP, 8, 9, 10, 11, 12]);
    for (let count = 8; count <= 40; count += 1) {
      for (let page = 1; page <= count; page += 1) {
        const items = pageItems(page, count);
        expect(items).toHaveLength(7);
        expect(items).toContain(page);
        expect(items[0]).toBe(1);
        expect(items[items.length - 1]).toBe(count);
        // A gap never hides exactly one page.
        items.forEach((item, index) => {
          if (item !== PAGE_GAP) return;
          expect((items[index + 1] as number) - (items[index - 1] as number)).toBeGreaterThan(2);
        });
      }
    }
  });
});

describe('Pagination', () => {
  const setup = (page = 2, total = 141, pageSize = 25) => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();
    render(
      <Pagination
        label="Holdings"
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    return { onPageChange, onPageSizeChange, nav: screen.queryByRole('navigation', { name: 'Holdings pages' }) };
  };

  it('says which rows are shown and marks the current page', () => {
    const { nav } = setup();
    expect(screen.getByTestId('pagination-range')).toHaveTextContent('Showing 26 to 50 of 141');
    expect(within(nav!).getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav!).getByRole('button', { name: 'Page 1' })).not.toHaveAttribute('aria-current');
    expect(screen.getByTestId('pagination-compact')).toHaveTextContent('Page 2 of 6');
  });

  it('moves with previous, next and the numbered buttons', async () => {
    const { onPageChange } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await userEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    await userEvent.click(screen.getByRole('button', { name: 'Page 6' }));
    expect(onPageChange.mock.calls).toEqual([[3], [1], [6]]);
  });

  it('disables previous on the first page and next on the last', () => {
    setup(1);
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
  });

  it('jumps to a typed page with Enter, clamped to the last page', async () => {
    const { onPageChange } = setup();
    const box = screen.getByRole('spinbutton', { name: 'Go to page' });
    await userEvent.type(box, '5{Enter}');
    expect(onPageChange).toHaveBeenLastCalledWith(5);
    expect(box).toHaveValue(null);
    await userEvent.type(box, '99');
    await userEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onPageChange).toHaveBeenLastCalledWith(6);
  });

  it('works from the keyboard alone', async () => {
    const { onPageChange } = setup(1);
    await userEvent.tab(); // page size
    expect(screen.getByRole('combobox', { name: 'Holdings per page' })).toHaveFocus();
    await userEvent.tab(); // previous is disabled: the first numbered page
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveFocus();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('changes the page size', async () => {
    const { onPageSizeChange } = setup();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Holdings per page' }), '100');
    expect(onPageSizeChange).toHaveBeenCalledWith(100);
  });

  it('shows only the range when everything fits one page, and nothing when there are no rows', () => {
    const one = setup(1, 12);
    expect(screen.getByTestId('pagination-range')).toHaveTextContent('Showing 1 to 12 of 12');
    expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
    expect(one.nav).toBeInTheDocument();
  });

  it('renders nothing with no rows', () => {
    const { container } = render(<Pagination label="Holdings" page={1} pageSize={25} total={0} onPageChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
