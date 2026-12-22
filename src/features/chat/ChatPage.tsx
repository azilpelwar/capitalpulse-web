import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatTransportProvider } from '@/features/chat/chatTransport';
import { useAskAi, type AskAiSession } from '@/features/chat/session/askAi';
import { AskAiProvider } from '@/features/chat/session/AskAiProvider';
import { ChatView } from '@/features/chat/ChatView';
import { ConversationSidebar } from '@/features/chat/conversations/ConversationSidebar';
import { useConversations } from '@/features/chat/conversations/useConversations';
import { useChatPrefill } from '@/features/chat/prefill';
import { useKeyboardInset } from '@/features/chat/useKeyboardInset';

/**
 * The full chat page. It shows the app's one chat (the same conversation as
 * the Ask AI drawer); rendered on its own, outside the app shell, it brings
 * its own.
 */
export function ChatPage(props: { frame?: 'app' | 'parent' } = {}) {
  const session = useAskAi();
  if (session) return <ChatPageBody {...props} session={session} />;
  return (
    <AskAiProvider>
      <ChatPageWithOwnSession {...props} />
    </AskAiProvider>
  );
}

function ChatPageWithOwnSession(props: { frame?: 'app' | 'parent' }) {
  const session = useAskAi();
  return session ? <ChatPageBody {...props} session={session} /> : null;
}

function ChatPageBody({ frame = 'app', session }: { frame?: 'app' | 'parent'; session: AskAiSession }) {
  const { chat, transport, transportPending: mockPending } = session;
  const [drawerOpen, setDrawerOpen] = useState(false);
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
