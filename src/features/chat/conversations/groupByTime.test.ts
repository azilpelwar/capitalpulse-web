import { describe, expect, it } from 'vitest';
import {
  conversationGroupId,
  formatConversationTime,
  groupConversations,
} from '@/features/chat/conversations/groupByTime';

// Local-time dates, so the test does not depend on the machine's time zone.
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const NOW = new Date(2026, 5, 10, 15, 0).getTime();

describe('conversationGroupId', () => {
  it('splits on local midnight and on six days back', () => {
    expect(conversationGroupId(at(2026, 6, 10, 0, 1), NOW)).toBe('today');
    expect(conversationGroupId(at(2026, 6, 9, 23, 59), NOW)).toBe('week');
    expect(conversationGroupId(at(2026, 6, 4, 0, 1), NOW)).toBe('week');
    expect(conversationGroupId(at(2026, 6, 3, 23, 59), NOW)).toBe('older');
    expect(conversationGroupId('garbage', NOW)).toBe('older');
    // A clock slightly ahead on the server still reads as today.
    expect(conversationGroupId(at(2026, 6, 10, 15, 5), NOW)).toBe('today');
  });
});

describe('groupConversations', () => {
  const item = (id: string, updatedAt: string) => ({ id, title: id, updatedAt });

  it('keeps the incoming order inside each group and leaves empty groups out', () => {
    const groups = groupConversations(
      [
        item('a', at(2026, 6, 10, 14)),
        item('b', at(2026, 6, 10, 9)),
        item('c', at(2026, 1, 2)),
        item('d', at(2025, 12, 2)),
      ],
      NOW,
    );
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Today', ['a', 'b']],
      ['Older', ['c', 'd']],
    ]);
    expect(groupConversations([], NOW)).toEqual([]);
  });

  it('names the middle group', () => {
    expect(groupConversations([item('w', at(2026, 6, 8))], NOW)[0]!.label).toBe('Earlier this week');
  });
});

describe('formatConversationTime', () => {
  it('fits the stamp to the group', () => {
    expect(formatConversationTime(at(2026, 6, 10, 9, 5), NOW, 'en-US')).toMatch(/9:05/);
    expect(formatConversationTime(at(2026, 6, 8), NOW, 'en-US')).toBe('Mon');
    expect(formatConversationTime(at(2026, 3, 2), NOW, 'en-US')).toBe('Mar 2');
    expect(formatConversationTime(at(2025, 3, 2), NOW, 'en-US')).toBe('Mar 2, 2025');
    expect(formatConversationTime('garbage', NOW)).toBe('');
  });
});
