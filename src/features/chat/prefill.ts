import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CHAT_PREFILL_PARAM, readChatPrefill } from '@/utils/chatPrefill';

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
