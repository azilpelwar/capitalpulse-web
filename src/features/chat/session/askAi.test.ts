import { describe, expect, it } from 'vitest';
import { describeChatContext } from '@/features/chat/chatContext';
import { boundItems } from '@/features/chat/session/askAi';

describe('boundItems', () => {
  it('drops empty entries and keeps labels and values inside what the server accepts', () => {
    const items = boundItems([
      { label: 'Section', value: '  To   review ' },
      false,
      null,
      { label: 'Category', value: '' },
      { label: 'x'.repeat(40), value: 'y'.repeat(200) },
    ]);
    expect(items[0]).toEqual({ label: 'Section', value: 'To review' });
    expect(items).toHaveLength(2);
    expect(items[1]?.label).toHaveLength(24);
    expect(items[1]?.value).toHaveLength(80);
  });

  it('never passes more than 8 entries', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ label: `Filter ${i}`, value: 'on' }));
    expect(boundItems(many)).toHaveLength(8);
  });
});

describe('describeChatContext', () => {
  it('names the page, then what narrows it', () => {
    expect(
      describeChatContext({
        page: 'holdings',
        items: [
          { label: 'Grouped by', value: 'sector' },
          { label: 'Account', value: 'Maple Brokerage' },
        ],
      }),
    ).toBe('Holdings · sector · Maple Brokerage');
    expect(describeChatContext({ page: 'other', items: [] })).toBe('CapitalPulse');
  });
});
