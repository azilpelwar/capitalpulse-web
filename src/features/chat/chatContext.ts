import type { ChatPageContext } from '@/features/chat/contract';

/** The one line shown wherever the chat appears, also with the phone keyboard open. */
export const CHAT_DISCLAIMER = 'AI can make mistakes. Not financial advice.';

export const CHAT_PAGE_NAMES: Record<ChatPageContext['page'], string> = {
  overview: 'Overview',
  holdings: 'Holdings',
  spending: 'Spending',
  connections: 'Connections',
  settings: 'Settings',
  other: 'CapitalPulse',
};

/** "Spending · Transactions · December 2026 · Groceries": the page, then the values that narrow it. */
export function describeChatContext(context: ChatPageContext): string {
  return [CHAT_PAGE_NAMES[context.page], ...context.items.map((item) => item.value)].join(' · ');
}
