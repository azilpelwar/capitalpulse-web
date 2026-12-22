import type { ConversationSummary } from '@/features/chat/contract';

export type ConversationGroupId = 'today' | 'week' | 'older';

export interface ConversationGroup {
  id: ConversationGroupId;
  label: string;
  items: ConversationSummary[];
}

const LABELS: Record<ConversationGroupId, string> = {
  today: 'Today',
  week: 'Earlier this week',
  older: 'Older',
};

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(ms: number): number {
  const date = new Date(ms);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Which group a timestamp falls in, in the viewer's own time zone. Unreadable dates are "older". */
export function conversationGroupId(updatedAt: string, now: number): ConversationGroupId {
  const ms = Date.parse(updatedAt);
  if (!Number.isFinite(ms)) return 'older';
  const today = startOfDay(now);
  if (ms >= today) return 'today';
  // The six days before today.
  if (ms >= today - 6 * DAY_MS) return 'week';
  return 'older';
}

/**
 * Today / Earlier this week / Older, keeping the order the list arrived in
 * (the API sends newest first). Empty groups are left out.
 */
export function groupConversations(items: readonly ConversationSummary[], now: number): ConversationGroup[] {
  const buckets: Record<ConversationGroupId, ConversationSummary[]> = { today: [], week: [], older: [] };
  for (const item of items) {
    buckets[conversationGroupId(item.updatedAt, now)].push(item);
  }
  return (['today', 'week', 'older'] as const)
    .filter((id) => buckets[id].length > 0)
    .map((id) => ({ id, label: LABELS[id], items: buckets[id] }));
}

/** Short stamp that fits the group: the time today, the weekday this week, the date before that. */
export function formatConversationTime(updatedAt: string, now: number, locale?: string): string {
  const ms = Date.parse(updatedAt);
  if (!Number.isFinite(ms)) return '';
  const date = new Date(ms);
  switch (conversationGroupId(updatedAt, now)) {
    case 'today':
      return date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
    case 'week':
      return date.toLocaleDateString(locale, { weekday: 'short' });
    default:
      return date.toLocaleDateString(locale, {
        month: 'short',
        day: 'numeric',
        ...(date.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}),
      });
  }
}
