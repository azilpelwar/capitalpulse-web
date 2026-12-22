import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { navIdFromPathname } from '@/app/navItems';
import { ChatTransportProvider } from '@/features/chat/chatTransport';
import type { ChatPageContext } from '@/features/chat/contract';
import { AskAiActionsContext, AskAiContext, chatDraft, lastConversation, type AskAiItem, type AskAiSession, type AskAiSidePanel } from '@/features/chat/session/askAi';
import { useChat } from '@/features/chat/useChat';
import { CHAT_PREFILL_PARAM } from '@/utils/chatPrefill';

const PAGE_OF_NAV: Record<string, ChatPageContext['page']> = {
  overview: 'overview',
  portfolio: 'holdings',
  spending: 'spending',
  connections: 'connections',
  settings: 'settings',
};

/** DEV only: `?mockChat=` swaps the network for canned streams (screenshots, UI checks). */
function useChatTransportFromUrl() {
  const [searchParams] = useSearchParams();
  // Read the params only in DEV so production builds drop mock wiring.
  const mockParam = import.meta.env.DEV ? searchParams.get('mockChat') : null;
  const mockConfirmParam = import.meta.env.DEV ? searchParams.get('mockConfirm') : null;
  const mockChartFetchParam = import.meta.env.DEV ? searchParams.get('mockChartFetch') : null;
  const [fetchImpl, setFetchImpl] = useState<typeof fetch | undefined>(undefined);

  useEffect(() => {
    // Gated on DEV so production builds tree-shake mock mode out.
    if (!import.meta.env.DEV || !mockParam) return undefined;
    let cancelled = false;
    void import('@/features/chat/mocks/mockFetch').then((mod) => {
      if (cancelled) return;
      const target = mod.parseMockChatParam(mockParam);
      if (!target) return;
      const confirm = mod.parseMockConfirmParam(mockConfirmParam ?? '') ?? 'ok';
      const chartOpts = mod.parseMockChartFetchParam(mockChartFetchParam);
      // Wrap in an updater so React does not call the fetch impl as a reducer.
      setFetchImpl(() => mod.createMockFetch(target, { chunking: 'lines', delayMs: 40, confirm, ...chartOpts }));
    });
    return () => {
      cancelled = true;
    };
  }, [mockParam, mockConfirmParam, mockChartFetchParam]);

  const transport = useMemo(
    () =>
      mockParam && fetchImpl
        ? {
            fetchImpl,
            // Mock mode never talks to Clerk; satisfy streamChat's auth header builder.
            getToken: async () => 'dev-mock-token',
          }
        : {},
    [mockParam, fetchImpl],
  );
  return { transport, pending: Boolean(mockParam) && !fetchImpl };
}

/** Holds the one chat of the app shell. See `AskAiSession`. */
export function AskAiProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const onChatPage = location.pathname.endsWith('/chat');
  const { transport, pending } = useChatTransportFromUrl();

  const [pageItems, setItems] = useState<{ path: string; items: AskAiItem[] }>({ path: '', items: [] });
  const [contextOn, setContextOn] = useState(true);
  const [wantOpen, setWantOpen] = useState(false);
  const [sidePanel, setSidePanel] = useState<AskAiSidePanel | null>(null);

  const nav = navIdFromPathname(location.pathname.replace(/^\/dev\/app/, ''));
  const page = PAGE_OF_NAV[nav] ?? 'other';
  const pageContext = useMemo<ChatPageContext | null>(
    () =>
      onChatPage
        ? null
        : { page, items: pageItems.path === location.pathname ? pageItems.items : [] },
    [onChatPage, page, pageItems, location.pathname],
  );

  // Read at send time, so the question carries what is open at that moment.
  const contextRef = useRef<ChatPageContext | undefined>(undefined);
  useEffect(() => {
    contextRef.current = contextOn && pageContext ? pageContext : undefined;
  }, [contextOn, pageContext]);
  const getContext = useCallback(() => contextRef.current, []);

  const chat = useChat(useMemo(() => ({ ...transport, getContext }), [transport, getContext]));
  const { inputMessage, setInputMessage, startNewChat: startNew, openConversation, activeConversationId } = chat;

  // The unsent draft comes back after a reload, on this device.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const draft = chatDraft.read();
    // A question handed over in the link wins over an older draft.
    if (draft && !new URLSearchParams(window.location.search).has(CHAT_PREFILL_PARAM)) setInputMessage(draft);
  }, [setInputMessage]);
  useEffect(() => {
    if (restored.current) chatDraft.write(inputMessage);
  }, [inputMessage]);

  // The conversation that was open comes back the first time the chat is shown after a reload.
  const chatShown = wantOpen || onChatPage;
  const reopened = useRef(false);
  useEffect(() => {
    if (reopened.current || !chatShown || pending) return;
    reopened.current = true;
    const id = lastConversation.read();
    if (id) void openConversation(id);
  }, [chatShown, pending, openConversation]);
  useEffect(() => {
    if (reopened.current) lastConversation.write(activeConversationId);
  }, [activeConversationId]);

  const setPageItems = useCallback((path: string, items: readonly AskAiItem[]) => {
    setItems((current) => {
      // A page that is leaving clears only its own entry.
      if (items.length === 0 && current.path !== path) return current;
      return { path, items: [...items] };
    });
  }, []);

  const openDrawer = useCallback(
    (question?: string) => {
      if (question) setInputMessage(question);
      setWantOpen(true);
    },
    [setInputMessage],
  );
  const closeDrawer = useCallback(() => setWantOpen(false), []);
  const startNewChat = useCallback(() => {
    setContextOn(true);
    startNew();
  }, [startNew]);

  const session = useMemo<AskAiSession>(
    () => ({
      chat: { ...chat, startNewChat },
      transport,
      transportPending: pending,
      // The full chat page is the chat: no drawer over it.
      open: wantOpen && !onChatPage,
      openDrawer,
      closeDrawer,
      pageContext,
      contextOn,
      setContextOn,
      setPageItems,
      sidePanel,
      setSidePanel,
    }),
    [chat, startNewChat, transport, pending, wantOpen, onChatPage, openDrawer, closeDrawer, pageContext, contextOn, setPageItems, sidePanel],
  );

  const actions = useMemo(() => ({ openDrawer, closeDrawer, setPageItems, setSidePanel }), [openDrawer, closeDrawer, setPageItems]);

  return (
    <AskAiActionsContext.Provider value={actions}>
      <AskAiContext.Provider value={session}>
        <ChatTransportProvider value={transport}>{children}</ChatTransportProvider>
      </AskAiContext.Provider>
    </AskAiActionsContext.Provider>
  );
}
