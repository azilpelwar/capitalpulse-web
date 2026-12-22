import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  mapChatError,
  type ChatNotice,
  type ChatNoticeAction,
} from '@/features/chat/chatErrors';
import {
  createAssistantMessage,
  createTurnState,
  markConnectionLost,
  markStopped,
  reduceStreamEvent,
  resetAssistantForRetry,
  type AssistantMessage,
  type ChatTurnState,
  type ChatUiMessage,
  type UserMessage,
} from '@/features/chat/chatState';
import type { ChatPageContext, ConfirmRequest, DisplayCurrency } from '@/features/chat/contract';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import { isAbortError } from '@/lib/api/errors';
import {
  isChatApiError,
  streamChat,
  type ChatStreamEvent,
} from '@/services/chat';
import {
  postConfirm,
  type ConfirmCallResult,
} from '@/services/chatConfirm';
import { getConversationMessages } from '@/services/conversations';
import { browserTimeZone } from '@/features/spending/format';
import { messagesFromHistory } from '@/features/chat/conversations/history';
import { conversationTitleFromMessage } from '@/features/chat/conversations/useConversations';

const MAX_MESSAGE_LENGTH = 4000;
/** Auto-scroll when the user is within this many px of the bottom (D8). */
const NEAR_BOTTOM_PX = 120;

const WELCOME_TEXT =
  "Hi! I'm your AI portfolio assistant. I can analyze your investments across USD, CAD, and INR currencies. Try asking me about your portfolio performance or investment insights!";

function welcomeMessage(): AssistantMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    status: 'done',
    segments: [{ kind: 'text', text: WELCOME_TEXT }],
    toolTrace: [],
    requestText: '',
    attempt: 0,
    createdAt: Date.now(),
  };
}

export type UseChatOptions = {
  fetchImpl?: typeof fetch;
  /** Optional token getter (tests / DEV mock). When omitted, streamChat uses getFreshAuthHeaders(). */
  getToken?: () => Promise<string | null>;
  /** Read when a question is sent: what the user has open. Sent with the question and shown on it. */
  getContext?: () => ChatPageContext | undefined;
};

export type UseChatResult = {
  messages: ChatUiMessage[];
  inputMessage: string;
  setInputMessage: (value: string) => void;
  isStreaming: boolean;
  sendMessage: (text?: string) => Promise<void>;
  stop: () => void;
  retry: (assistantId: string) => Promise<void>;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  /** Message-list scroller. Auto-scroll targets only this element. */
  messageListRef: RefObject<HTMLDivElement | null>;
  /** Content wrapper inside the scroller. Observed so late-sizing charts still follow. */
  messageContentRef: RefObject<HTMLDivElement | null>;
  inputError: string | null;
  notice: ChatNotice | null;
  dismissNotice: () => void;
  /** POST /chat/confirm via the same fetchImpl / getToken as the stream (D10). */
  decideAction: (
    req: ConfirmRequest,
    signal: AbortSignal,
  ) => Promise<ConfirmCallResult>;
  activeConversationId: string | undefined;
  /** Set once when a turn creates a conversation, so the sidebar can show it immediately. */
  pendingConversation: { id: string; title: string } | null;
  isOpeningConversation: boolean;
  openConversation: (id: string) => Promise<void>;
  startNewChat: () => void;
};

function toDisplayCurrency(value: string): DisplayCurrency {
  if (value === 'USD' || value === 'CAD' || value === 'INR') {
    return value;
  }
  return 'CAD';
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useChat(options: UseChatOptions = {}): UseChatResult {
  const { displayCurrency: hookCurrency } = useDisplayCurrency();
  const displayCurrency = toDisplayCurrency(hookCurrency);

  const [messages, setMessages] = useState<ChatUiMessage[]>(() => [welcomeMessage()]);
  const [activeConversationId, setActiveConversationId] = useState<
    string | undefined
  >(undefined);
  const [pendingConversation, setPendingConversation] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [isOpeningConversation, setIsOpeningConversation] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [notice, setNotice] = useState<ChatNotice | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const messageContentRef = useRef<HTMLDivElement | null>(null);
  /**
   * User intent, not the distance after a render. A chart or chip row can
   * grow the list by more than NEAR_BOTTOM_PX in one frame; measuring then
   * would stop following a turn the user never scrolled away from.
   */
  const stickToBottomRef = useRef(true);
  /** Depth of scrollTo calls we issued, so their scroll events are not user intent. */
  const programmaticScrollDepthRef = useRef(0);
  const conversationIdRef = useRef<string | undefined>(undefined);
  const openRequestRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  /** Synchronous guard so two rapid sends/retries cannot both start. */
  const inFlightRef = useRef(false);
  const messagesRef = useRef(messages);
  const fetchImplRef = useRef(options.fetchImpl);
  const getTokenRef = useRef(options.getToken);
  const getContextRef = useRef(options.getContext);
  const mountedRef = useRef(true);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    fetchImplRef.current = options.fetchImpl;
  }, [options.fetchImpl]);

  useEffect(() => {
    getTokenRef.current = options.getToken;
  }, [options.getToken]);

  useEffect(() => {
    getContextRef.current = options.getContext;
  }, [options.getContext]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const scrollListToBottom = useCallback(() => {
    const scroller = messageListRef.current;
    if (!scroller || !stickToBottomRef.current || !mountedRef.current) {
      return;
    }
    if (typeof scroller.scrollTo !== 'function') {
      return;
    }
    // Instant while following. Smooth restarts on every delta and loses the
    // bottom when a chart or the chip row lands in one frame.
    programmaticScrollDepthRef.current += 1;
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'auto' });
    window.requestAnimationFrame(() => {
      programmaticScrollDepthRef.current = Math.max(
        0,
        programmaticScrollDepthRef.current - 1,
      );
    });
  }, []);

  useEffect(() => {
    const scroller = messageListRef.current;
    const content = messageContentRef.current;
    if (!scroller) {
      return undefined;
    }

    let lastScrollTop = scroller.scrollTop;
    let pointerId: number | null = null;

    const distanceFromBottom = () =>
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;

    const onScroll = () => {
      if (programmaticScrollDepthRef.current > 0) {
        lastScrollTop = scroller.scrollTop;
        return;
      }
      // A shrinking row (tool trace collapsing, a chart replacing a placeholder)
      // clamps scrollTop without the user doing anything. Only a scrollbar drag
      // counts as a user scroll here.
      const draggedUp =
        pointerId !== null && scroller.scrollTop < lastScrollTop;
      if (draggedUp) {
        stickToBottomRef.current = false;
      } else if (distanceFromBottom() <= NEAR_BOTTOM_PX) {
        stickToBottomRef.current = true;
      }
      lastScrollTop = scroller.scrollTop;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }
      pointerId = event.pointerId;
    };

    const onPointerUp = (event: PointerEvent) => {
      if (pointerId === event.pointerId) {
        pointerId = null;
      }
    };

    const onWheel = (event: WheelEvent) => {
      if (event.deltaY < 0 && !event.ctrlKey) {
        stickToBottomRef.current = false;
      }
    };

    let lastTouchY: number | null = null;
    const onTouchStart = (event: TouchEvent) => {
      lastTouchY = event.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY;
      if (y == null || lastTouchY == null) {
        return;
      }
      // Finger moving down scrolls the content upward.
      if (y > lastTouchY + 2) {
        stickToBottomRef.current = false;
      }
      lastTouchY = y;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLInputElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'PageUp' || event.key === 'ArrowUp' || event.key === 'Home') {
        stickToBottomRef.current = false;
      }
    };

    scroller.addEventListener('scroll', onScroll);
    scroller.addEventListener('pointerdown', onPointerDown);
    scroller.addEventListener('wheel', onWheel, { passive: true });
    scroller.addEventListener('touchstart', onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);

    let observer: ResizeObserver | null = null;
    if (content && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        scrollListToBottom();
      });
      observer.observe(content);
    }

    return () => {
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('pointerdown', onPointerDown);
      scroller.removeEventListener('wheel', onWheel);
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      observer?.disconnect();
    };
  }, [scrollListToBottom]);

  useEffect(() => {
    scrollListToBottom();
  }, [messages, isStreaming, scrollListToBottom]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const dismissNotice = useCallback(() => {
    setNotice(null);
  }, []);

  const applyNoticeAction = useCallback((action: ChatNoticeAction) => {
    if (action === 'clear_conversation') {
      conversationIdRef.current = undefined;
    }
  }, []);

  const patchAssistant = useCallback((assistant: AssistantMessage) => {
    setMessages((prev) =>
      prev.map((message) => (message.id === assistant.id ? assistant : message)),
    );
  }, []);

  const runStream = useCallback(
    async (args: {
      text: string;
      assistantId: string;
      conversationId?: string;
      seed?: AssistantMessage;
      context?: ChatPageContext;
    }) => {
      const { text, assistantId, conversationId, seed } = args;

      const previous = abortRef.current;
      const controller = new AbortController();
      abortRef.current = controller;
      // Abort any prior run only after this controller is installed, so the
      // prior run's finally sees it is no longer current and skips cleanup.
      previous?.abort();

      const assistant =
        seed !== undefined
          ? resetAssistantForRetry(seed)
          : createAssistantMessage(assistantId, text);

      let turn: ChatTurnState = createTurnState(assistant, conversationId);
      patchAssistant(turn.assistant);
      setIsStreaming(true);
      setNotice(null);
      setInputError(null);

      const isCurrentRun = (): boolean => abortRef.current === controller;

      try {
        const body: {
          message: string;
          displayCurrency: DisplayCurrency;
          conversationId?: string;
          context?: ChatPageContext;
          timezone: string;
        } = {
          message: text,
          displayCurrency,
          // Same zone the Spending page sends, so "this month" matches it.
          timezone: browserTimeZone(),
        };
        if (args.context) {
          body.context = args.context;
        }
        if (conversationId) {
          body.conversationId = conversationId;
        }

        const iterator = streamChat(body, {
          signal: controller.signal,
          fetchImpl: fetchImplRef.current,
          getToken: getTokenRef.current,
        });

        let next = await iterator.next();
        while (!next.done) {
          if (!isCurrentRun()) {
            // Superseded by a newer run — finalize this assistant only.
            turn = markStopped(turn);
            patchAssistant(turn.assistant);
            return;
          }
          const event = next.value as ChatStreamEvent;
          turn = reduceStreamEvent(turn, event);
          if (turn.conversationId) {
            if (
              !conversationId &&
              conversationIdRef.current !== turn.conversationId
            ) {
              setPendingConversation({
                id: turn.conversationId,
                title: conversationTitleFromMessage(text),
              });
            }
            conversationIdRef.current = turn.conversationId;
            setActiveConversationId(turn.conversationId);
          }
          patchAssistant(turn.assistant);
          next = await iterator.next();
        }
        if (!isCurrentRun()) {
          turn = markStopped(turn);
          patchAssistant(turn.assistant);
          return;
        }

        const receivedDone = next.value?.receivedDone === true;

        if (controller.signal.aborted) {
          turn = markStopped(turn);
          patchAssistant(turn.assistant);
          return;
        }

        if (!receivedDone && turn.assistant.status === 'streaming') {
          turn = markConnectionLost(turn);
          patchAssistant(turn.assistant);
          setNotice({ text: 'Connection lost', action: 'retry' });
        }
      } catch (error: unknown) {
        if (isAbortError(error) || controller.signal.aborted) {
          // Always mark this run's assistant stopped (local `turn`), even when
          // superseded — but only the current run may touch shared flags.
          turn = markStopped(turn);
          patchAssistant(turn.assistant);
          return;
        }

        if (!isCurrentRun()) {
          return;
        }

        const mapped = mapChatError(error);
        if (mapped) {
          applyNoticeAction(mapped.action);
          setNotice(mapped);

          if (mapped.action === 'retry') {
            const lost = markConnectionLost(turn);
            turn = {
              ...lost,
              assistant: { ...lost.assistant, notice: mapped.text },
            };
            patchAssistant(turn.assistant);
          } else {
            turn = {
              ...turn,
              assistant: {
                ...turn.assistant,
                status: 'error',
                notice: mapped.text,
              },
            };
            patchAssistant(turn.assistant);
          }

          if (
            mapped.clearConversationId ||
            (isChatApiError(error) && error.code === 'CONVERSATION_NOT_FOUND')
          ) {
            conversationIdRef.current = undefined;
          }
        }
      } finally {
        // Only the latest run may clear shared streaming state.
        if (isCurrentRun()) {
          abortRef.current = null;
          setIsStreaming(false);
          inFlightRef.current = false;
        }
      }
    },
    [applyNoticeAction, displayCurrency, patchAssistant],
  );

  const startNewChat = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    openRequestRef.current += 1;
    conversationIdRef.current = undefined;
    setActiveConversationId(undefined);
    setIsOpeningConversation(false);
    setIsStreaming(false);
    stickToBottomRef.current = true;
    setInputMessage('');
    setInputError(null);
    setNotice(null);
    setMessages([welcomeMessage()]);
  }, []);

  const openConversation = useCallback(async (id: string) => {
    const requestId = openRequestRef.current + 1;
    openRequestRef.current = requestId;
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setIsStreaming(false);
    conversationIdRef.current = id;
    setActiveConversationId(id);
    setIsOpeningConversation(true);
    setNotice(null);
    setInputError(null);

    try {
      const page = await getConversationMessages(id, {
        fetchImpl: fetchImplRef.current,
        getToken: getTokenRef.current,
      });
      if (openRequestRef.current !== requestId) {
        return;
      }
      const loaded = messagesFromHistory(page.messages);
      stickToBottomRef.current = true;
      setMessages(loaded.length > 0 ? loaded : [welcomeMessage()]);
    } catch (error: unknown) {
      if (openRequestRef.current !== requestId || isAbortError(error)) {
        return;
      }
      const mapped = mapChatError(error);
      if (mapped?.clearConversationId) {
        conversationIdRef.current = undefined;
        setActiveConversationId(undefined);
        setMessages([welcomeMessage()]);
      }
      if (mapped) {
        setNotice(mapped);
      }
    } finally {
      if (openRequestRef.current === requestId) {
        setIsOpeningConversation(false);
      }
    }
  }, []);

  const sendMessage = useCallback(
    async (textArg?: string) => {
      if (inFlightRef.current || isOpeningConversation) return;

      const raw = textArg ?? inputMessage;
      const text = raw.trim();

      if (!text) {
        setInputError('Enter a message to send.');
        return;
      }
      if (text.length > MAX_MESSAGE_LENGTH) {
        setInputError(`Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
        return;
      }

      inFlightRef.current = true;
      stickToBottomRef.current = true;

      setInputError(null);
      setNotice(null);

      const context = getContextRef.current?.();
      const userMessage: UserMessage = {
        id: newId('user'),
        role: 'user',
        text,
        createdAt: Date.now(),
        ...(context ? { context } : {}),
      };
      const assistantId = newId('assistant');
      const assistant = createAssistantMessage(assistantId, text);

      setMessages((prev) => [...prev, userMessage, assistant]);
      if (textArg === undefined) {
        setInputMessage('');
      }

      await runStream({
        text,
        assistantId,
        conversationId: conversationIdRef.current,
        ...(context ? { context } : {}),
      });
    },
    [inputMessage, isOpeningConversation, runStream],
  );

  const stop = useCallback(() => {
    const controller = abortRef.current;
    if (!controller || controller.signal.aborted) {
      return;
    }
    controller.abort();
    // Allow a new send/retry immediately. The aborted run's finally must not
    // clear shared state once a newer run has replaced abortRef.
    inFlightRef.current = false;
  }, []);

  const retry = useCallback(
    async (assistantId: string) => {
      if (inFlightRef.current) return;

      const assistant = messagesRef.current.find(
        (message): message is AssistantMessage =>
          message.role === 'assistant' && message.id === assistantId,
      );
      if (!assistant || !assistant.requestText) return;

      inFlightRef.current = true;
      stickToBottomRef.current = true;

      const reset = resetAssistantForRetry(assistant);
      setMessages((prev) =>
        prev.map((message) => (message.id === assistantId ? reset : message)),
      );

      await runStream({
        text: assistant.requestText,
        assistantId,
        conversationId: conversationIdRef.current,
        seed: assistant,
      });
    },
    [runStream],
  );

  const decideAction = useCallback(
    async (
      req: ConfirmRequest,
      signal: AbortSignal,
    ): Promise<ConfirmCallResult> => {
      return postConfirm(req, {
        signal,
        fetchImpl: fetchImplRef.current,
        getToken: getTokenRef.current,
      });
    },
    [],
  );

  return {
    messages,
    inputMessage,
    setInputMessage,
    isStreaming,
    sendMessage,
    stop,
    retry,
    messagesEndRef,
    messageListRef,
    messageContentRef,
    inputError,
    notice,
    dismissNotice,
    decideAction,
    activeConversationId,
    pendingConversation,
    isOpeningConversation,
    openConversation,
    startNewChat,
  };
}

export { MAX_MESSAGE_LENGTH };
