import { useEffect, useRef } from 'react';
import { ChatView } from '@/features/chat/ChatView';
import { describeChatContext } from '@/features/chat/chatContext';
import { useAskAi, type AskAiSession } from '@/features/chat/session/askAi';
import { useKeyboardInset } from '@/features/chat/useKeyboardInset';
import { AppIcon } from '@/design/Icons';

const headerButton =
  'flex h-10 w-10 shrink-0 items-center justify-center rounded-cp border-0 bg-transparent text-cp-muted transition-colors hover:bg-cp-canvas hover:text-cp-text';

/** "Looking at ...": what the next question will be asked about, with a way to leave it out. */
export function LookingAt({ session }: { session: AskAiSession }) {
  const { pageContext, contextOn, setContextOn } = session;
  if (!pageContext) return null;
  return (
    <div
      data-testid="looking-at"
      className="flex min-w-0 items-start gap-2 rounded-cp border border-cp-border bg-cp-canvas px-2.5 py-1.5 text-xs text-cp-muted"
    >
      <span className="flex h-4 shrink-0 items-center">
        <AppIcon name={contextOn ? 'eye' : 'eyeOff'} size={14} color="currentColor" />
      </span>
      <span className="line-clamp-2 min-w-0 flex-1 leading-4" title={contextOn ? describeChatContext(pageContext) : undefined}>
        {contextOn ? (
          <>
            Looking at <span className="font-medium text-cp-text">{describeChatContext(pageContext)}</span>
          </>
        ) : (
          'Not using what you have open'
        )}
      </span>
      <button
        type="button"
        onClick={() => setContextOn(!contextOn)}
        className="-my-1.5 -mr-1.5 min-h-8 shrink-0 rounded-cp border-0 bg-transparent px-2 text-xs font-medium text-cp-accent hover:underline"
      >
        {contextOn ? 'Don\u2019t use' : 'Use it'}
      </button>
    </div>
  );
}

interface AskAiDrawerProps {
  /** Name of the page behind the drawer, for the phone's back arrow. */
  pageName: string;
  onExpand: () => void;
}

/**
 * The assistant beside the page: docked on wide screens (the page narrows),
 * over the page on medium ones, the whole screen on a phone.
 */
export function AskAiDrawer({ pageName, onExpand }: AskAiDrawerProps) {
  const session = useAskAi();
  const open = session?.open ?? false;
  const closeDrawer = session?.closeDrawer;
  const panelRef = useRef<HTMLElement | null>(null);
  const keyboard = useKeyboardInset();

  useEffect(() => {
    if (!open) return undefined;
    // Typing can start right away; on a phone that would open the keyboard over the answer.
    if (window.matchMedia?.('(min-width: 768px)').matches) {
      panelRef.current?.querySelector('textarea')?.focus({ preventScroll: true });
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closeDrawer?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, closeDrawer]);

  if (!session || !open) return null;
  const { chat, sidePanel } = session;
  // The close button leaves the place beside the page empty: a panel under the drawer goes too.
  const closeAll = () => {
    sidePanel?.dismiss();
    session.closeDrawer();
  };

  return (
    <aside
      ref={panelRef}
      aria-label="Ask AI"
      data-testid="ask-ai-drawer"
      className="fixed inset-0 z-[60] flex flex-col bg-cp-card md:inset-y-0 md:left-auto md:right-0 md:top-16 md:z-40 md:w-[420px] md:max-w-full md:border-l md:border-cp-border"
      style={keyboard > 0 ? { bottom: keyboard } : undefined}
    >
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-cp-border px-2">
        <button
          type="button"
          onClick={session.closeDrawer}
          className="flex min-h-10 min-w-0 items-center gap-1.5 rounded-cp border-0 bg-transparent px-2 text-sm font-medium text-cp-accent md:hidden"
        >
          <AppIcon name="arrowLeft" size={18} color="currentColor" />
          <span className="truncate">{sidePanel ? sidePanel.label : pageName}</span>
        </button>
        {sidePanel && (
          <button
            type="button"
            onClick={session.closeDrawer}
            aria-label={`Back to ${sidePanel.label}`}
            title={`Back to ${sidePanel.label}`}
            data-testid="ask-ai-back"
            className={`${headerButton} hidden md:flex`}
          >
            <AppIcon name="arrowLeft" size={18} color="currentColor" />
          </button>
        )}
        <h2 className={`m-0 hidden min-w-0 flex-1 items-center gap-2 truncate text-[15px] font-medium text-cp-text md:flex ${sidePanel ? '' : 'pl-2'}`}>
          <AppIcon name="spark" size={18} color="var(--cp-accent)" />
          Ask AI
        </h2>
        <span className="flex-1 md:hidden" />
        <button type="button" className={headerButton} aria-label="New chat" title="New chat" onClick={chat.startNewChat}>
          <AppIcon name="plus" size={18} color="currentColor" />
        </button>
        <button
          type="button"
          className={headerButton}
          aria-label="Open the full chat page"
          title="Open the full chat page"
          onClick={onExpand}
        >
          <AppIcon name="expand" size={18} color="currentColor" />
        </button>
        <button
          type="button"
          className={`${headerButton} hidden md:flex`}
          aria-label="Close Ask AI"
          title="Close"
          onClick={closeAll}
        >
          <AppIcon name="close" size={18} color="currentColor" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <ChatView
          embedded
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
          contextSlot={<LookingAt session={session} />}
        />
      </div>
    </aside>
  );
}
