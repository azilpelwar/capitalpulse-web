import { createContext, useContext, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import type { ChatPageContext } from '@/features/chat/contract';
import type { UseChatResult } from '@/features/chat/useChat';
import type { ChatTransportValue } from '@/features/chat/useChatTransport';

export type AskAiItem = ChatPageContext['items'][number];

/**
 * One chat for the whole signed-in app. It lives in the app shell, so the
 * conversation, a streaming answer, the charts and the unsent draft stay when
 * the user moves between pages; the Ask AI drawer and the full chat page both
 * show it.
 */
export interface AskAiSession {
  chat: UseChatResult;
  transport: ChatTransportValue;
  /** DEV mock transport still loading: lists that need the transport wait. */
  transportPending: boolean;
  /** The drawer is open. Always false on the full chat page. */
  open: boolean;
  /** Open the drawer; with a question, put it in the composer. Never sends it. */
  openDrawer: (question?: string) => void;
  closeDrawer: () => void;
  /** What the user has open right now, or null where there is nothing to say (the chat page). */
  pageContext: ChatPageContext | null;
  /** "Don't use" turns the context off until the next new chat. */
  contextOn: boolean;
  setContextOn: (on: boolean) => void;
  /** Pages describe what they have open; see `useAskAiItems`. */
  setPageItems: (path: string, items: readonly AskAiItem[]) => void;
  /** A page's own panel that sits where the drawer sits, or null. See `AskAiSidePanel`. */
  sidePanel: AskAiSidePanel | null;
  setSidePanel: (panel: AskAiSidePanel | null) => void;
}

/**
 * A panel of the page that uses the drawer's place beside the page (the
 * details of one holding, say). The two never show together: opening Ask AI
 * covers the panel and offers a way back to it. The shell keeps the same
 * room free for either.
 */
export interface AskAiSidePanel {
  /** What the way back is called: "TSLA details". */
  label: string;
  /** Close the panel for good (the drawer's close button closes both). */
  dismiss: () => void;
}

export const AskAiContext = createContext<AskAiSession | null>(null);

/**
 * The part of the session that never changes while an answer streams. Pages
 * and insight cards use this one, so a streaming answer does not redraw them.
 */
export type AskAiActions = Pick<AskAiSession, 'openDrawer' | 'closeDrawer' | 'setPageItems' | 'setSidePanel'>;
export const AskAiActionsContext = createContext<AskAiActions | null>(null);

/** null outside the app shell: callers then fall back to a link to the chat page. */
export function useAskAiActions(): AskAiActions | null {
  return useContext(AskAiActionsContext);
}

/** null outside the app shell (isolated pages in tests, the kiosk). */
export function useAskAi(): AskAiSession | null {
  return useContext(AskAiContext);
}

const MAX_ITEMS = 8;
const clean = (text: string, max: number) => text.replace(/\s+/g, ' ').trim().slice(0, max);

/** Drop empty pairs and keep the labels inside what the server accepts. */
export function boundItems(items: readonly (AskAiItem | null | undefined | false)[]): AskAiItem[] {
  return items
    .filter((item): item is AskAiItem => Boolean(item))
    .map((item) => ({ label: clean(item.label, 24), value: clean(item.value, 80) }))
    .filter((item) => item.label !== '' && item.value !== '')
    .slice(0, MAX_ITEMS);
}

/**
 * A page tells Ask AI what it has open: the tab, the period, the filters, the
 * selected item. Labels only, never amounts. Entries are kept per route, so
 * a page that is on its way out cannot overwrite the next one.
 */
export function useAskAiItems(items: readonly (AskAiItem | null | undefined | false)[]): void {
  const path = useLocation().pathname;
  const setPageItems = useAskAiActions()?.setPageItems;
  const key = JSON.stringify(boundItems(items));
  useEffect(() => {
    if (!setPageItems) return undefined;
    setPageItems(path, JSON.parse(key) as AskAiItem[]);
    return () => setPageItems(path, []);
  }, [setPageItems, path, key]);
}

const DRAFT_KEY = 'cp-chat-draft';
const CONVERSATION_KEY = 'cp-chat-conversation';

/** The unsent question, kept on this device so a reload does not lose it. */
export const chatDraft = {
  read(): string {
    try {
      return window.localStorage.getItem(DRAFT_KEY) ?? '';
    } catch {
      return '';
    }
  },
  write(text: string): void {
    try {
      if (text === '') window.localStorage.removeItem(DRAFT_KEY);
      else window.localStorage.setItem(DRAFT_KEY, text.slice(0, 4000));
    } catch {
      // Storage is full or blocked: the draft then lives only as long as the page.
    }
  },
};

/** The conversation that was open, so a reload comes back to it. An id only, never its text. */
export const lastConversation = {
  read(): string | null {
    try {
      return window.localStorage.getItem(CONVERSATION_KEY);
    } catch {
      return null;
    }
  },
  write(id: string | undefined): void {
    try {
      if (id) window.localStorage.setItem(CONVERSATION_KEY, id);
      else window.localStorage.removeItem(CONVERSATION_KEY);
    } catch {
      // Without storage a reload starts a new chat; the old one stays in the list.
    }
  },
};
