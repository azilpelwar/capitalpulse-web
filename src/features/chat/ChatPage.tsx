import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChatTransportProvider } from '@/features/chat/chatTransport';
import { ChatView } from '@/features/chat/ChatView';
import { ConversationSidebar } from '@/features/chat/conversations/ConversationSidebar';
import { useConversations } from '@/features/chat/conversations/useConversations';
import { useChat } from '@/features/chat/useChat';
import { useChatPrefill } from '@/features/chat/prefill';
import { useKeyboardInset } from '@/features/chat/useKeyboardInset';

export function ChatPage({ frame = 'app' }: { frame?: 'app' | 'parent' } = {}) {
  const [searchParams] = useSearchParams();
  // Read the param only in DEV so production builds drop mock wiring.
  const mockParam = import.meta.env.DEV ? searchParams.get('mockChat') : null;
  const mockConfirmParam = import.meta.env.DEV
    ? searchParams.get('mockConfirm')
    : null;
  const mockChartFetchParam = import.meta.env.DEV
    ? searchParams.get('mockChartFetch')
    : null;
  const [fetchImpl, setFetchImpl] = useState<typeof fetch | undefined>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    // Gated on DEV so production builds tree-shake mock mode out.
    if (!import.meta.env.DEV || !mockParam) {
      return;
    }

    let cancelled = false;

    void import('@/features/chat/mocks/mockFetch').then((mod) => {
      if (cancelled) return;
      const target = mod.parseMockChatParam(mockParam);
      if (!target) {
        return;
      }
      const confirm =
        mod.parseMockConfirmParam(mockConfirmParam ?? '') ?? 'ok';
      const chartOpts = mod.parseMockChartFetchParam(mockChartFetchParam);
      // Wrap in an updater so React does not call the fetch impl as a reducer.
      setFetchImpl(() =>
        mod.createMockFetch(target, {
          chunking: 'lines',
          delayMs: 40,
          confirm,
          ...chartOpts,
        }),
      );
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

  const mockPending = Boolean(mockParam) && !fetchImpl;
  const chat = useChat(transport);
  // "Ask AI about this" links from other pages arrive as /chat?q=<question>.
  useChatPrefill(chat.setInputMessage);
  const conversations = useConversations(transport, { enabled: !mockPending });
  const {
    items: conversationItems,
    refresh: refreshConversations,
    rememberConversation,
  } = conversations;
  const knownConversationIds = useRef(new Set<string>());
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  // Phone keyboard open: the bottom nav is under the keys, so reserve the keyboard's height instead.
  const keyboard = useKeyboardInset();

  useEffect(() => {
    for (const item of conversationItems) {
      knownConversationIds.current.add(item.id);
    }
  }, [conversationItems]);

  useEffect(() => {
    const pending = chat.pendingConversation;
    if (!pending || knownConversationIds.current.has(pending.id)) {
      return;
    }
    knownConversationIds.current.add(pending.id);
    rememberConversation({
      id: pending.id,
      title: pending.title,
      updatedAt: new Date().toISOString(),
    });
    void refreshConversations();
  }, [chat.pendingConversation, rememberConversation, refreshConversations]);

  const sidebarProps = {
    items: conversations.items,
    activeId: chat.activeConversationId,
    status: conversations.status,
    error: conversations.error,
    refreshFailed: conversations.refreshFailed,
    sessionExpired: conversations.sessionExpired,
    hasMore: conversations.nextCursor !== null,
    onRefresh: () => {
      void conversations.refresh();
    },
    onLoadMore: () => {
      void conversations.loadMore();
    },
    onOpen: (id: string) => {
      closeDrawer();
      void chat.openConversation(id);
    },
    onRename: conversations.rename,
    onDelete: async (id: string) => {
      const message = await conversations.remove(id);
      if (!message && id === chat.activeConversationId) {
        chat.startNewChat();
      }
      return message;
    },
    onNewChat: () => {
      closeDrawer();
      chat.startNewChat();
    },
  };

  return (
    <ChatTransportProvider value={transport}>
      <div
        className={`flex min-h-0 overflow-hidden bg-cp-canvas ${
          frame === 'parent'
            ? 'h-full'
            : 'h-[calc(100dvh-4rem-1px-5rem)] md:h-[calc(100dvh-4rem-1px)]'
        }`}
        style={
          frame === 'app' && keyboard > 0
            ? { height: `calc(100dvh - 4rem - 1px - ${keyboard}px)` }
            : undefined
        }
      >
        <ConversationSidebar
          {...sidebarProps}
          className="hidden md:flex"
        />
        {drawerOpen ? (
          <div className="fixed inset-0 z-[60] flex md:hidden">
            <button
              type="button"
              aria-label="Close conversations"
              className="absolute inset-0 bg-black/40"
              onClick={closeDrawer}
            />
            <div className="relative z-10 h-full">
              <ConversationSidebar
                {...sidebarProps}
                onClose={closeDrawer}
                className="flex"
              />
            </div>
          </div>
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <ChatView
            messages={chat.messages}
            inputMessage={chat.inputMessage}
            setInputMessage={chat.setInputMessage}
            isStreaming={chat.isStreaming}
            messagesEndRef={chat.messagesEndRef}
            messageListRef={chat.messageListRef}
            messageContentRef={chat.messageContentRef}
            sendMessage={chat.sendMessage}
            stop={chat.stop}
            retry={chat.retry}
            inputError={chat.inputError}
            notice={chat.notice}
            decideAction={chat.decideAction}
            isOpeningConversation={chat.isOpeningConversation}
            onOpenConversations={() => setDrawerOpen(true)}
          />
        </div>
      </div>
    </ChatTransportProvider>
  );
}

export default ChatPage;
