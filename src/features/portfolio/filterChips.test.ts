import { describe, expect, it } from 'vitest';
import { collapsedChips, MAX_CHIPS } from '@/features/portfolio/filterChips';

const chips = (count: number, selected: number[] = []) =>
  Array.from({ length: count }, (_, index) => ({ key: `c${index}`, selected: selected.includes(index) }));
const keys = (list: { key: string }[]) => list.map((chip) => chip.key);

describe('collapsed filter chips', () => {
  it('shows every chip when there are no more than the limit', () => {
    expect(collapsedChips(chips(MAX_CHIPS))).toHaveLength(MAX_CHIPS);
    expect(collapsedChips(chips(2))).toHaveLength(2);
  });

  it('shows the first five of a longer list', () => {
    expect(keys(collapsedChips(chips(12)))).toEqual(['c0', 'c1', 'c2', 'c3', 'c4']);
  });

  it('always keeps the selected chip on screen, still five in all and in the list order', () => {
    expect(keys(collapsedChips(chips(12, [9])))).toEqual(['c0', 'c1', 'c2', 'c3', 'c9']);
    expect(keys(collapsedChips(chips(12, [1, 9])))).toEqual(['c0', 'c1', 'c2', 'c3', 'c9']);
    expect(keys(collapsedChips(chips(12, [4, 11])))).toEqual(['c0', 'c1', 'c2', 'c4', 'c11']);
    expect(keys(collapsedChips(chips(12, [2])))).toEqual(['c0', 'c1', 'c2', 'c3', 'c4']);
  });
});
