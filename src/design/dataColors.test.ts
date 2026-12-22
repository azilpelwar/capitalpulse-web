import { describe, expect, it } from 'vitest';
import {
  createDataColorScale,
  dataColorVar,
  dataTintVar,
  foldSeries,
  normalizeDataKey,
} from '@/design/dataColors';

const NINE = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota'];

describe('createDataColorScale', () => {
  it('assigns slots in the fixed order, one per entity', () => {
    const scale = createDataColorScale(['Alpha', 'Beta', 'Gamma']);
    expect(scale.slot('Alpha')).toBe(1);
    expect(scale.slot('Beta')).toBe(2);
    expect(scale.slot('Gamma')).toBe(3);
    expect(scale.color('Beta')).toBe('var(--cp-data-2)');
  });

  it('never cycles: the 9th entity and unknown entities fold into "other"', () => {
    const scale = createDataColorScale(NINE);
    expect(scale.slot('Theta')).toBe(8);
    expect(scale.slot('Iota')).toBe('other');
    expect(scale.has('Iota')).toBe(false);
    expect(scale.slot('Never seen')).toBe('other');
    expect(scale.color('Never seen')).toBe('var(--cp-data-other)');
    expect(scale.keys).toHaveLength(8);
  });

  it('keeps the colour of the survivors when the list is filtered', () => {
    const scale = createDataColorScale(NINE);
    const survivors = NINE.filter((name) => name !== 'Alpha' && name !== 'Gamma');
    expect(survivors.map((name) => scale.slot(name))).toEqual([2, 4, 5, 6, 7, 8, 'other']);
  });

  it('matches keys without regard to case or spacing, and skips duplicates and blanks', () => {
    const scale = createDataColorScale(['Real  Estate', 'real estate', '', null, 'Energy']);
    expect(scale.slot(' REAL ESTATE ')).toBe(1);
    expect(scale.slot('energy')).toBe(2);
    expect(scale.slot(undefined)).toBe('other');
    expect(normalizeDataKey('  Real   Estate ')).toBe('real estate');
  });
});

describe('data colour helpers', () => {
  it('builds theme-following CSS values', () => {
    expect(dataColorVar(3)).toBe('var(--cp-data-3)');
    expect(dataColorVar('other')).toBe('var(--cp-data-other)');
    expect(dataTintVar(1)).toBe('color-mix(in srgb, var(--cp-data-1) 16%, transparent)');
  });

  it('folds a long series into the first eight and the rest', () => {
    const folded = foldSeries(NINE);
    expect(folded.items).toHaveLength(8);
    expect(folded.other).toEqual(['Iota']);
    expect(foldSeries(['a', 'b']).other).toEqual([]);
  });
});
