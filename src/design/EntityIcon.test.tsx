import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { CategoryIcon, SectorIcon } from '@/design/EntityIcon';
import { categoryIconName, sectorIconName, OTHER_ENTITY_ICON } from '@/design/entityIcons';
import { createDataColorScale } from '@/design/dataColors';

describe('sectorIconName', () => {
  it.each([
    ['Information Technology', 'tech'],
    ['Financial Services', 'bank'],
    ['Banks', 'bank'],
    ['Energy', 'energy'],
    ['Consumer Discretionary', 'bag'],
    ['Health Care', 'health'],
    ['Industrials', 'industry'],
    ['Utilities', 'utilities'],
    ['Real Estate', 'building'],
    ['Basic Materials', 'materials'],
    ['Communication Services', 'broadcast'],
    ['ETFs', 'funds'],
    ['Mutual funds', 'funds'],
    ['Cash', 'coins'],
  ])('maps %s by keyword', (name, icon) => {
    expect(sectorIconName(name)).toBe(icon);
  });

  it('falls back to the neutral icon for unknown or missing sectors', () => {
    expect(sectorIconName('Quantum Widgets')).toBe(OTHER_ENTITY_ICON);
    expect(sectorIconName('')).toBe(OTHER_ENTITY_ICON);
    expect(sectorIconName(null)).toBe(OTHER_ENTITY_ICON);
  });
});

describe('categoryIconName', () => {
  it.each([
    ['Groceries', 'basket'],
    ['Pets', 'paw'],
    ['Dog food', 'paw'],
    ['Coffee', 'coffee'],
    ['Date night dinner', 'dining'],
    ['Car repairs', 'car'],
    ['Home renovation', 'tools'],
    ['Parents', 'family'],
    ['Rent', 'home'],
    ['Sports', 'dumbbell'],
    ['Transport', 'bus'],
    ['Carpets', 'couch'],
    ['Hobbies', 'palette'],
    ['Kids activities', 'child'],
    ['Gym membership', 'dumbbell'],
    ['Life insurance', 'shield'],
    ['Birthday gifts', 'gift'],
    ['Donations', 'donate'],
    ['Income', 'income'],
    ['Other', 'tag'],
  ])('maps %s by its words', (name, icon) => {
    expect(categoryIconName(name)).toBe(icon);
  });

  it('falls back to the neutral icon for an unknown category', () => {
    expect(categoryIconName('zorbing')).toBe(OTHER_ENTITY_ICON);
  });
});

describe('SectorIcon / CategoryIcon', () => {
  it('tints the well with the data colour of the entity', () => {
    const scale = createDataColorScale(['Technology', 'Energy']);
    const { container } = render(<SectorIcon name="Energy" slot={scale.slot('Energy')} />);
    const well = container.firstElementChild as HTMLElement;
    expect(well.getAttribute('data-slot')).toBe('2');
    expect(well.getAttribute('data-icon')).toBe('energy');
    expect(well.getAttribute('style')).toContain('var(--cp-data-2)');
    expect(well.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows the first letter of a category no rule knows', () => {
    const { container } = render(<CategoryIcon name="zorbing" />);
    expect(container).toHaveTextContent(/^Z$/);
    expect(container.querySelector('svg')).toBeNull();
  });

  it('uses the neutral colour and icon when there is no name', () => {
    const { container } = render(<CategoryIcon name="" />);
    const well = container.firstElementChild as HTMLElement;
    expect(well.getAttribute('data-slot')).toBe('other');
    expect(well.getAttribute('data-icon')).toBe(OTHER_ENTITY_ICON);
    expect(well.getAttribute('style')).toContain('var(--cp-data-other)');
  });
});
