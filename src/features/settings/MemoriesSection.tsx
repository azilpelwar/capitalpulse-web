import { useEffect, useRef, useState } from 'react';
import type { MemoryItem } from '@/features/chat/contract';
import type { ChatTransportValue } from '@/features/chat/useChatTransport';
import { mapChatError } from '@/features/chat/chatErrors';
import { AppIcon } from '@/design/Icons';
import { Button } from '@/components/ui/Button';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { isAbortError } from '@/lib/api/errors';
import { deleteMemory, listMemories } from '@/services/memories';

type LoadStatus = 'loading' | 'ready' | 'error';

function formatSavedAt(createdAt: string): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) {
    return createdAt;
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function MemoriesSection({
  transport = {},
}: {
  transport?: ChatTransportValue;
}) {
  const transportRef = useRef(transport);
  const requestRef = useRef(0);
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    transportRef.current = transport;
  }, [transport]);

  useEffect(() => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    let active = true;

    listMemories(transportRef.current)
      .then((page) => {
        if (!active || requestRef.current !== requestId) {
          return;
        }
        setItems(page.items);
        setError(null);
        setStatus('ready');
      })
      .catch((caught: unknown) => {
        if (!active || requestRef.current !== requestId || isAbortError(caught)) {
          return;
        }
        setStatus('error');
        setError(mapChatError(caught)?.text ?? 'Something went wrong. Try again.');
      });

    return () => {
      active = false;
    };
  }, [reloadToken, transport.fetchImpl]);

  async function remove(id: string): Promise<void> {
    setDeletingId(id);
    setDeleteError(null);
    try {
      await deleteMemory(id, transportRef.current);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (caught: unknown) {
      if (isAbortError(caught)) {
        return;
      }
      setDeleteError(mapChatError(caught)?.text ?? 'Something went wrong. Try again.');
    } finally {
      setDeletingId((current) => (current === id ? null : current));
    }
  }

  return (
    <SettingsSection
      id="memory"
      icon="comment"
      title="What the assistant remembers"
      description="Facts you confirmed. Deleting one removes it from future chats."
    >
      {status === 'loading' ? (
        <p className="border-t border-cp-border pt-4 text-sm text-cp-muted" role="status">
          Loading memories…
        </p>
      ) : null}

      {status === 'error' ? (
        <div className="space-y-3 border-t border-cp-border pt-4" role="alert">
          <p className="text-sm text-cp-text">{error}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setStatus('loading');
              setReloadToken((value) => value + 1);
            }}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {status === 'ready' && items.length === 0 ? (
        <p className="border-t border-cp-border pt-4 text-sm text-cp-muted">
          Nothing saved yet. When you tell AI Chat something worth keeping, like the currency you
          prefer, it asks before saving it here.
        </p>
      ) : null}

      {status === 'ready' && items.length > 0 ? (
        <ul className="divide-y divide-cp-border rounded-cp border border-cp-border">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm text-cp-text">{item.text}</p>
                <p className="mt-0.5 text-xs text-cp-muted">
                  Saved {formatSavedAt(item.createdAt)}
                </p>
              </div>
              <button
                type="button"
                disabled={deletingId === item.id}
                onClick={() => void remove(item.id)}
                aria-label={`Delete memory: ${item.text}`}
                title="Delete"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-cp border border-cp-border text-cp-muted transition-colors hover:border-cp-loss-border hover:text-cp-loss focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <AppIcon
                  name={deletingId === item.id ? 'spinner' : 'trash'}
                  size={16}
                  color="currentColor"
                  className={deletingId === item.id ? 'motion-safe:animate-spin' : ''}
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {deleteError ? (
        <p className="mt-3 text-sm text-cp-loss" role="alert">
          {deleteError}
        </p>
      ) : null}
    </SettingsSection>
  );
}
