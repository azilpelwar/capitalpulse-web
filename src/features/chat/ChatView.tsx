import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CHAT_DISCLAIMER, describeChatContext } from '@/features/chat/chatContext';
import type { ChatNotice } from '@/features/chat/chatErrors';
import type { AssistantMessage, ChatUiMessage } from '@/features/chat/chatState';
import { ChartCard } from '@/features/chat/charts/ChartCard';
import { ChartErrorFallback } from '@/features/chat/charts/ChartErrorFallback';
import { ConfirmCard } from '@/features/chat/confirm/ConfirmCard';
import type { DecideAction } from '@/features/chat/confirm/useConfirmCard';
import { Markdown } from '@/features/chat/markdown/Markdown';
import { followUpsForTools } from '@/features/chat/followUps';
import { STARTER_QUESTIONS, STARTER_QUESTIONS_NO_HOLDINGS } from '@/features/chat/starterQuestions';
import { PortfolioContext } from '@/contexts/usePortfolio';
import { ToolTracePanel } from '@/features/chat/trace/ToolTracePanel';
import { MAX_MESSAGE_LENGTH } from '@/features/chat/useChat';
import { AppIcon } from '@/design/Icons';
import { IconWell } from '@/design/IconWell';
import { getPalette } from '@/design/tokens';
import { Button } from '@/components/ui/Button';
import { useSystemTheme } from '@/hooks/useSystemTheme';

function FollowUpChips({
  tools,
  excludeText,
  disabled,
  onSend,
}: {
  tools: string[];
  excludeText?: string;
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  const headingId = useId();
  const chips = followUpsForTools(tools, excludeText);
  return (
    <div className="mt-2.5">
      <p id={headingId} className="text-xs text-cp-muted mb-2">
        Suggested follow-ups
      </p>
      <div aria-labelledby={headingId} className="flex flex-wrap gap-2">
        {chips.map((text) => (
          <button
            key={text}
            type="button"
            disabled={disabled}
            onClick={() => {
              onSend(text);
            }}
            className="min-h-10 px-3.5 py-1.5 text-[13px] text-left bg-cp-card border border-cp-border text-cp-muted hover:text-cp-text hover:border-primary-300 rounded-[20px] motion-safe:transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export interface ChatViewProps {
  messages: ChatUiMessage[];
  inputMessage: string;
  setInputMessage: (v: string) => void;
  isStreaming: boolean;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  messageListRef?: RefObject<HTMLDivElement | null>;
  messageContentRef?: RefObject<HTMLDivElement | null>;
  sendMessage: (text?: string) => void;
  stop: () => void;
  retry: (assistantId: string) => void;
  inputError: string | null;
  notice: ChatNotice | null;
  decideAction: DecideAction;
  /** Mobile drawer toggle. Hidden when omitted (tests). */
  onOpenConversations?: () => void;
  isOpeningConversation?: boolean;
  /** Inside the Ask AI drawer: the drawer has its own title bar, and the column is narrow. */
  embedded?: boolean;
  /** Shown above the composer: what the next question will be asked about ("Looking at ..."). */
  contextSlot?: ReactNode;
}

/** "2:14 PM": the time only; the conversation list carries the day. */
function formatMessageTime(createdAt: string | number | Date): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function hasRenderableText(message: AssistantMessage): boolean {
  return message.segments.some(
    (segment) => segment.kind === 'text' && segment.text.length > 0,
  );
}

function hasUserMessage(messages: ChatUiMessage[]): boolean {
  return messages.some((message) => message.role === 'user');
}

function showsFollowUps(message: AssistantMessage): boolean {
  if (message.id === 'welcome' || message.status !== 'done') {
    return false;
  }
  return message.stopReason === 'end_turn' || message.stopReason === 'max_tokens';
}

function latestFollowUpMessageId(messages: ChatUiMessage[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role === 'assistant') {
      return showsFollowUps(message) ? message.id : null;
    }
  }
  return null;
}

function useCompactComposer(): boolean {
  const [compact, setCompact] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 639px)').matches;
  });

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const query = window.matchMedia('(max-width: 639px)');
    const onChange = () => {
      setCompact(query.matches);
    };
    query.addEventListener('change', onChange);
    return () => {
      query.removeEventListener('change', onChange);
    };
  }, []);

  return compact;
}

function lastUserMessageText(messages: ChatUiMessage[]): string | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role === 'user') {
      return message.text;
    }
  }
  return undefined;
}

function OpeningConversationSkeleton() {
  const rows = [
    { align: 'justify-start', width: 'w-[70%]', tone: 'bg-cp-card' },
    { align: 'justify-end', width: 'w-[46%]', tone: 'bg-cp-accent-soft-strong' },
    { align: 'justify-start', width: 'w-[62%]', tone: 'bg-cp-card' },
  ] as const;

  return (
    <div role="status" className="space-y-4">
      <p className="sr-only">Loading conversation…</p>
      {rows.map((row) => (
        <div key={`${row.align}-${row.width}`} className={`flex ${row.align}`}>
          <div
            aria-hidden="true"
            className={`h-16 ${row.width} max-w-3xl animate-pulse rounded-cp-md border border-cp-border ${row.tone}`}
          />
        </div>
      ))}
    </div>
  );
}

function AssistantBody({
  message,
  isLive,
}: {
  message: AssistantMessage;
  isLive: boolean;
}) {
  const showThinking =
    message.status === 'streaming' &&
    !hasRenderableText(message) &&
    message.toolTrace.length === 0;

  // Joined text for a single sr-only live region (B1 / D7) — charts stay
  // outside it and segments still render in stream order.
  const liveText = message.segments
    .filter((segment) => segment.kind === 'text')
    .map((segment) => (segment.kind === 'text' ? segment.text : ''))
    .join('');

  return (
    <div className="space-y-2 min-w-0 max-w-full">
      {isLive ? (
        <div aria-live="polite" className="sr-only">
          {/* Rendered Markdown so SRs hear prose, not raw #/** /| syntax (B3). */}
          <Markdown text={liveText} />
        </div>
      ) : null}
      {message.segments.map((segment, index) => {
        switch (segment.kind) {
          case 'text':
            return (
              <div
                key={`${message.id}-text-${index}`}
                className="break-words"
                dir="auto"
              >
                <Markdown text={segment.text} />
              </div>
            );
          case 'chart':
            return (
              <ChartCard
                key={`${message.id}:${message.attempt}:${segment.chart.chartId}:${index}`}
                chart={segment.chart}
              />
            );
          case 'chart_error':
            return (
              <ChartErrorFallback
                key={`${message.id}-chart-error-${index}`}
                title={segment.title}
                asOf={segment.asOf || undefined}
              />
            );
          case 'pending_action':
            // Confirm cards render outside this body (D9 / #17).
            return null;
          default: {
            const _exhaustive: never = segment;
            return _exhaustive;
          }
        }
      })}
      {showThinking ? (
        <div className="flex items-center gap-2">
          <AppIcon
            name="spinner"
            size={16}
            color="var(--cp-accent)"
            className="motion-safe:animate-spin"
          />
          <span className="text-cp-muted text-[15px]">Thinking…</span>
        </div>
      ) : null}
    </div>
  );
}

function StatusLine({
  message,
  notice,
  onRetry,
}: {
  message: AssistantMessage;
  notice: ChatNotice | null;
  onRetry: () => void;
}) {
  if (message.status === 'stopped') {
    return (
      <p role="status" className="text-xs mt-2 text-cp-muted">
        Stopped
      </p>
    );
  }

  if (message.status === 'connection_lost') {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <p role="status" className="text-xs text-cp-muted">
          {message.notice ?? notice?.text ?? 'Connection lost'}
        </p>
        <Button type="button" size="sm" variant="secondary" onClick={onRetry} className="min-h-11">
          Retry
        </Button>
      </div>
    );
  }

  if (message.status === 'error' && message.notice) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <p role="status" className="text-xs text-cp-loss">
          {message.notice}
        </p>
        {notice?.action === 'sign_in' ? (
          <Link
            to="/login"
            className="text-xs text-cp-accent underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 rounded-sm min-h-11 inline-flex items-center"
          >
            Sign in
          </Link>
        ) : null}
        {notice?.action === 'retry' ? (
          <Button type="button" size="sm" variant="secondary" onClick={onRetry} className="min-h-11">
            Retry
          </Button>
        ) : null}
      </div>
    );
  }

  // Prefer notice (already generic for unknown stream codes) over raw streamError.message.
  if (message.status === 'done' && message.notice) {
    return (
      <p role="status" className="text-xs mt-2 text-cp-loss">
        {message.notice}
      </p>
    );
  }

  return null;
}

/** Unique pending_action segments by id (render-side safety net for #23). */
function uniquePendingActions(message: AssistantMessage) {
  const seen = new Set<string>();
  const result: Extract<
    AssistantMessage['segments'][number],
    { kind: 'pending_action' }
  >[] = [];
  for (const segment of message.segments) {
    if (segment.kind !== 'pending_action') {
      continue;
    }
    if (seen.has(segment.pendingActionId)) {
      continue;
    }
    seen.add(segment.pendingActionId);
    result.push(segment);
  }
  return result;
}

export function ChatView({
  messages,
  inputMessage,
  setInputMessage,
  isStreaming,
  messagesEndRef,
  messageListRef,
  messageContentRef,
  sendMessage,
  stop,
  retry,
  inputError,
  notice,
  decideAction,
  onOpenConversations,
  embedded = false,
  contextSlot,
  isOpeningConversation = false,
}: ChatViewProps) {
  const [theme] = useSystemTheme();
  const palette = getPalette(theme);
  const startersHeadingId = useId();
  // Optional: tests and DEV previews render ChatView without a PortfolioProvider.
  const portfolioContext = useContext(PortfolioContext);
  const loadPortfolio = portfolioContext?.loadPortfolio;
  useEffect(() => {
    // Cached for 30s in the provider, so this is cheap when Holdings was just open.
    void loadPortfolio?.();
  }, [loadPortfolio]);
  const counterId = useId();
  const inputErrorId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const wasStreamingRef = useRef(false);
  /** True when we moved focus to Stop for this turn (D6 restore target). */
  const focusOwnedByStopRef = useRef(false);

  // D6: move focus to Stop when a turn starts from composer/starter/body;
  // move back to textarea when the turn ends if focus was on Stop or body.
  useEffect(() => {
    const wasStreaming = wasStreamingRef.current;
    wasStreamingRef.current = isStreaming;

    if (!wasStreaming && isStreaming) {
      const active = document.activeElement;
      const textarea = textareaRef.current;
      const starterFocused =
        active instanceof HTMLElement &&
        active.getAttribute('data-starter-question') === 'true';
      const fromComposer =
        active === textarea ||
        (active instanceof HTMLElement &&
          active.getAttribute('aria-label') === 'Send message') ||
        starterFocused ||
        active === document.body ||
        active === null;
      if (fromComposer) {
        focusOwnedByStopRef.current = true;
        // Defer until Stop is mounted after the streaming commit.
        window.setTimeout(() => {
          const stopBtn = document.querySelector<HTMLElement>(
            '[aria-label="Stop generating"]',
          );
          stopBtn?.focus();
        }, 0);
      } else {
        focusOwnedByStopRef.current = false;
      }
      return;
    }

    if (wasStreaming && !isStreaming) {
      const active = document.activeElement;
      const stopStillFocused =
        active instanceof HTMLElement &&
        active.getAttribute('aria-label') === 'Stop generating';
      const onComposerControls =
        active instanceof HTMLElement &&
        (active.getAttribute('aria-label') === 'Send message' ||
          active === textareaRef.current);
      const lostToBody =
        active === document.body ||
        active === null ||
        // Detached Stop button after unmount.
        (active instanceof HTMLElement && !document.body.contains(active));
      // If we owned focus via Stop this turn, restore to the textarea when
      // Stop unmounts (focus often lands on body or the remounted Send).
      // Never steal focus from controls inside a message.
      const shouldRestore =
        focusOwnedByStopRef.current &&
        (stopStillFocused || lostToBody || onComposerControls);
      focusOwnedByStopRef.current = false;
      if (shouldRestore) {
        // Defer past React's commit and the browser's focus-restore onto Send.
        window.setTimeout(() => {
          textareaRef.current?.focus();
        }, 0);
      }
    }
  }, [isStreaming]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      // D9 (Lead): textarea stays enabled; only submit is blocked while streaming.
      if (!isStreaming) {
        sendMessage();
      }
    }
  };

  const charCount = inputMessage.length;
  const overLimit = charCount > MAX_MESSAGE_LENGTH;
  const showStarters = !isOpeningConversation && !hasUserMessage(messages);
  const hasNoHoldings =
    portfolioContext?.portfolioData != null &&
    (portfolioContext.portfolioData.holdings?.length ?? 0) === 0;
  const starterQuestions = hasNoHoldings ? STARTER_QUESTIONS_NO_HOLDINGS : STARTER_QUESTIONS;
  const latestUserText = lastUserMessageText(messages);
  const followUpMessageId = latestFollowUpMessageId(messages);
  const narrowScreen = useCompactComposer();
  // The drawer is as narrow as a phone, whatever the screen.
  const compactComposer = narrowScreen || embedded;
  const describedByIds = [
    counterId,
    inputError || overLimit ? inputErrorId : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-cp-canvas">
      {embedded ? null : (
        <div className="bg-cp-card border-b border-cp-border px-3 sm:px-6 py-3">
          <div className="flex items-center gap-3 max-w-[820px] mx-auto">
            {onOpenConversations ? (
              <button
                type="button"
                aria-label="Open conversations"
                onClick={onOpenConversations}
                className="md:hidden inline-flex min-h-11 min-w-11 items-center justify-center rounded-cp border border-cp-border text-cp-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
              >
                <AppIcon name="chat" size={18} color="currentColor" />
              </button>
            ) : null}
            {/* On a phone the conversations button takes this place. */}
            <span className={onOpenConversations ? 'hidden md:block' : undefined}>
              <IconWell palette={palette} tone="accent" size={36} radius={9}>
                <AppIcon name="chat" color={palette.accent} size={18} />
              </IconWell>
            </span>
            <div className="min-w-0">
              <h1 className="text-[18px] sm:text-[20px] font-medium leading-tight text-cp-text tracking-tight">
                Portfolio AI Assistant
              </h1>
              <p className="truncate text-[13px] text-cp-muted">Answers come from your own CapitalPulse data</p>
            </div>
          </div>
        </div>
      )}

      <div
        ref={messageListRef}
        className="relative min-h-0 flex-1 overflow-y-auto px-3 sm:px-6 py-4"
      >
        <div ref={messageContentRef} className="space-y-5 max-w-[820px] mx-auto">
          {isOpeningConversation ? (
            <OpeningConversationSkeleton />
          ) : (
          messages.map((message) => {
            if (message.role === 'user') {
              return (
                <div key={message.id} className="flex justify-end">
                  <div className="min-w-0 max-w-[85%] rounded-cp-md bg-cp-accent-soft px-4 py-2.5 text-cp-text sm:max-w-[70%]">
                    <div
                      className="whitespace-pre-wrap break-words text-[15px] leading-relaxed"
                      dir="auto"
                    >
                      {message.text}
                    </div>
                    <div className="mt-0.5 text-right text-[11px] tabular-nums text-cp-muted">
                      {message.context ? (
                        <span data-testid="asked-on" className="[overflow-wrap:anywhere]">
                          Asked on {describeChatContext(message.context)} ·{' '}
                        </span>
                      ) : null}
                      {formatMessageTime(message.createdAt)}
                    </div>
                  </div>
                </div>
              );
            }

            const isLive = message.status === 'streaming';
            const attemptKey = `${message.id}:${message.attempt}`;
            return (
              <div key={message.id} className="flex justify-start">
                <div className="flex gap-2 sm:gap-3 min-w-0 flex-1">
                  <div
                    aria-hidden="true"
                    className="hidden sm:flex flex-shrink-0 w-8 h-8 rounded-[8px] items-center justify-center bg-cp-accent-soft text-cp-accent"
                  >
                    <AppIcon name="chat" size={16} color="currentColor" />
                  </div>
                  <div className="min-w-0 flex-1 max-w-full">
                  <div className="px-3.5 py-3 sm:px-4 sm:py-4 rounded-cp-md bg-cp-card border border-cp-border text-cp-text min-w-0 max-w-full text-[15px] leading-relaxed">
                    <AssistantBody message={message} isLive={isLive} />
                    {/* Confirm cards sit outside aria-live text wrappers (D9), below body, above tool trace. */}
                    {uniquePendingActions(message).map((segment) => (
                      <ConfirmCard
                        key={`${message.id}:${message.attempt}:${segment.pendingActionId}`}
                        pendingActionId={segment.pendingActionId}
                        actionType={segment.actionType}
                        summary={segment.summary}
                        expiresAt={segment.expiresAt}
                        onDecide={decideAction}
                      />
                    ))}
                    {message.toolTrace.length > 0 ? (
                      <ToolTracePanel
                        key={attemptKey}
                        rows={message.toolTrace}
                        messageStatus={message.status}
                        attemptKey={attemptKey}
                      />
                    ) : null}
                    <StatusLine
                      message={message}
                      notice={
                        message.id === messages[messages.length - 1]?.id
                          ? notice
                          : null
                      }
                      onRetry={() => retry(message.id)}
                    />
                    <div className="mt-2 text-right text-[11px] tabular-nums text-cp-muted">
                      {formatMessageTime(message.createdAt)}
                    </div>
                  </div>
                    {message.id === followUpMessageId ? (
                      <FollowUpChips
                        tools={message.toolTrace.map((row) => row.name)}
                        excludeText={latestUserText}
                        disabled={isStreaming}
                        onSend={(text) => {
                          void sendMessage(text);
                        }}
                      />
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {notice &&
      notice.action !== 'retry' &&
      messages[messages.length - 1]?.role === 'assistant' &&
      (messages[messages.length - 1] as AssistantMessage).status !== 'error' &&
      (messages[messages.length - 1] as AssistantMessage).status !==
        'connection_lost' ? (
        <div className="px-3 sm:px-6 pb-2">
          <div className="max-w-[820px] mx-auto flex flex-wrap items-center gap-2 text-sm text-cp-muted">
            <span role="status">{notice.text}</span>
            {notice.action === 'sign_in' ? (
              <Link
                to="/login"
                className="text-cp-accent underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 rounded-sm"
              >
                Sign in
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {showStarters ? (
        <div className="px-3 sm:px-6 py-2">
          <div
            className="max-w-[820px] mx-auto"
            role="group"
            aria-labelledby={startersHeadingId}
          >
            {hasNoHoldings ? (
              <p className="text-sm text-cp-muted mb-3" data-testid="chat-no-holdings">
                You haven&apos;t added any holdings yet, so there&apos;s nothing to analyse.{' '}
                <Link
                  to="/portfolio?add=1"
                  className="text-cp-accent underline underline-offset-2"
                >
                  Add a holding
                </Link>{' '}
                or{' '}
                <Link to="/connections?add=1" className="text-cp-accent underline underline-offset-2">
                  connect an investment account
                </Link>{' '}
                to ask about your portfolio. General questions work now.
              </p>
            ) : null}
            <p
              id={startersHeadingId}
              className="text-sm text-cp-muted mb-3"
            >
              Try asking
            </p>
            <div className="flex flex-wrap gap-2">
              {starterQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  data-starter-question="true"
                  disabled={isStreaming}
                  onClick={() => {
                    void sendMessage(question);
                  }}
                  className="min-h-10 px-3.5 py-1.5 text-[13px] text-left bg-cp-card border border-cp-border text-cp-muted hover:text-cp-text hover:border-primary-300 rounded-[20px] motion-safe:transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div className="relative bg-cp-card border-t border-cp-border px-3 sm:px-6 pt-3 sm:pt-4 pb-3 sm:pb-4">
        <div className="max-w-[820px] mx-auto">
          {contextSlot ? <div className="mb-2">{contextSlot}</div> : null}
          <div className="flex items-end gap-2 sm:gap-3">
            <textarea
              ref={textareaRef}
              value={inputMessage}
              onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
                setInputMessage(e.target.value)
              }
              onKeyDown={handleKeyDown}
              placeholder={
                compactComposer
                  ? 'Ask about your money…'
                  : 'Ask me about your portfolio, net worth or spending'
              }
              aria-label="Message"
              aria-describedby={describedByIds}
              className="min-h-[46px] max-h-40 min-w-0 flex-1 px-4 py-[11px] bg-cp-canvas border border-cp-border rounded-cp text-cp-text placeholder:text-cp-muted focus:outline-none focus:ring-2 focus:ring-primary-300 focus:border-cp-accent resize-none text-base sm:text-[15px]"
              rows={1}
              aria-invalid={Boolean(inputError) || overLimit}
            />
            {isStreaming ? (
              <Button
                type="button"
                onClick={() => {
                  focusOwnedByStopRef.current = true;
                  stop();
                  // D6: Stop unmounts; return focus to the composer after the swap.
                  window.setTimeout(() => {
                    textareaRef.current?.focus();
                  }, 0);
                }}
                aria-label="Stop generating"
                className="h-[46px] shrink-0"
                icon={<AppIcon name="stop" size={16} color="currentColor" />}
              >
                Stop
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => sendMessage()}
                disabled={!inputMessage.trim() || overLimit}
                aria-label="Send message"
                className="h-[46px] min-w-[46px] shrink-0 max-sm:px-0"
                icon={<AppIcon name="send" size={16} color="currentColor" />}
              >
                <span className="hidden sm:inline">Send</span>
              </Button>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-xs text-cp-muted">
            <span id={inputErrorId} className="min-w-0">
              {inputError ? (
                <span className="text-cp-loss">{inputError}</span>
              ) : overLimit ? (
                <span className="text-cp-loss">
                  Message must be {MAX_MESSAGE_LENGTH} characters or fewer.
                </span>
              ) : (
                <span aria-hidden="true" className="hidden sm:inline">
                  Enter to send · Shift+Enter for a new line
                </span>
              )}
            </span>
            <span
              id={counterId}
              className={`tabular-nums ${overLimit ? 'text-cp-loss' : ''}`}
            >
              <span aria-hidden="true">
                {charCount.toLocaleString('en-US')} / {MAX_MESSAGE_LENGTH.toLocaleString('en-US')}
              </span>
              <span className="sr-only">
                {charCount} of {MAX_MESSAGE_LENGTH} characters
              </span>
            </span>
          </div>
          <p className="m-0 mt-1.5 text-center text-xs text-cp-muted" data-testid="chat-disclaimer">
            {CHAT_DISCLAIMER}
          </p>
        </div>
      </div>
    </div>
  );
}
