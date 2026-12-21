import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * "Ask AI about this": other pages link to AI Chat with a question already
 * typed in the composer. The question rides in `?q=`; the chat page copies it
 * into the input once and removes it from the URL. It is never sent
 * automatically, so the user stays in control of what goes to the assistant.
 */
export const CHAT_PREFILL_PARAM = 'q';
export const CHAT_PREFILL_MAX_LENGTH = 500;

function clean(question: string | null | undefined): string {
  return String(question ?? '').replace(/\s+/g, ' ').trim().slice(0, CHAT_PREFILL_MAX_LENGTH);
}

/** Link target that opens AI Chat with `question` in the composer. */
export function chatPrefillHref(question: string): string {
  const text = clean(question);
  if (!text) return '/chat';
  return `/chat?${new URLSearchParams({ [CHAT_PREFILL_PARAM]: text }).toString()}`;
}

/** The prefilled question in a query string, or null when there is none. */
export function readChatPrefill(searchParams: URLSearchParams): string | null {
  const text = clean(searchParams.get(CHAT_PREFILL_PARAM));
  return text || null;
}

/**
 * Copy `?q=` into the chat composer once, then drop the parameter so a reload
 * or a shared link does not prefill again.
 */
export function useChatPrefill(setInputMessage: (value: string) => void): void {
  const [searchParams, setSearchParams] = useSearchParams();
  const question = readChatPrefill(searchParams);
  const hasParam = searchParams.has(CHAT_PREFILL_PARAM);
  const applied = useRef<string | null>(null);

  useEffect(() => {
    if (!hasParam) return;
    if (question && applied.current !== question) {
      applied.current = question;
      setInputMessage(question);
    }
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(CHAT_PREFILL_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [hasParam, question, setInputMessage, setSearchParams]);
}
