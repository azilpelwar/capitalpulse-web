import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '@/design/Icons';
import { Button } from '@/components/ui/Button';
import type { ConversationSummary } from '@/features/chat/contract';
import {
  CONVERSATION_TITLE_MAX,
  validateConversationTitle,
} from '@/services/conversations';
import type { ConversationListStatus } from '@/features/chat/conversations/useConversations';
import {
  formatConversationTime,
  groupConversations,
} from '@/features/chat/conversations/groupByTime';

export type ConversationSidebarProps = {
  items: ConversationSummary[];
  activeId?: string;
  status: ConversationListStatus;
  error: string | null;
  /** List request failed; the current rows stay. */
  refreshFailed?: boolean;
  /** 401. Sign in instead of retrying the list. */
  sessionExpired?: boolean;
  hasMore: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
  onNewChat: () => void;
  /** When set, the sidebar is a dialog (mobile drawer). */
  onClose?: () => void;
  className?: string;
};

function ConversationListSkeleton() {
  return (
    <div role="status" className="px-2">
      <p className="sr-only">Loading conversations…</p>
      <ul className="space-y-1" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <li key={index} className="rounded-cp px-2 py-1">
            <div className="min-h-11 space-y-1.5 py-1">
              <div className="h-4 w-3/4 animate-pulse rounded bg-cp-canvas" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-cp-canvas" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ConversationSidebar({
  items,
  activeId,
  status,
  error,
  refreshFailed = false,
  sessionExpired = false,
  hasMore,
  onRefresh,
  onLoadMore,
  onOpen,
  onRename,
  onDelete,
  onNewChat,
  onClose,
  className = '',
}: ConversationSidebarProps) {
  const headingId = useId();
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [rowError, setRowError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const groups = useMemo(() => groupConversations(items, now), [items, now]);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  // Drawer only: Tab stays inside while it is open.
  const trapFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (!nodes || nodes.length === 0) return;
    const first = nodes[0]!;
    const last = nodes[nodes.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  useEffect(() => {
    if (onClose) {
      closeRef.current?.focus();
    }
  }, [onClose]);

  useEffect(() => {
    if (!onClose) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const startRename = (item: ConversationSummary) => {
    setPendingDeleteId(null);
    setRowError(null);
    setEditingId(item.id);
    setDraft(item.title);
  };

  const submitRename = async (id: string) => {
    const invalid = validateConversationTitle(draft);
    if (invalid) {
      setRowError(invalid);
      return;
    }
    setBusyId(id);
    const message = await onRename(id, draft);
    setBusyId(null);
    if (message) {
      setRowError(message);
      return;
    }
    setEditingId(null);
    setRowError(null);
  };

  const submitDelete = async (id: string) => {
    setBusyId(id);
    const message = await onDelete(id);
    setBusyId(null);
    if (message) {
      setRowError(message);
      return;
    }
    setPendingDeleteId(null);
    setRowError(null);
  };

  const shell = (
    <div className="flex h-full w-[264px] max-w-[85vw] flex-col border-r border-cp-border bg-cp-card">
      {onClose ? (
        <div className="flex items-center justify-between gap-2 border-b border-cp-border py-2 pl-4 pr-2">
          <h2 id={headingId} className="text-[15px] font-medium text-cp-text">
            Conversations
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close conversations"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-cp text-cp-muted hover:text-cp-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
          >
            <AppIcon name="close" size={16} color="currentColor" />
          </button>
        </div>
      ) : (
        <h2 id={headingId} className="sr-only">
          Conversations
        </h2>
      )}

      <div className="px-3 pb-2 pt-4">
        <Button
          type="button"
          variant="secondary"
          className="w-full min-h-11"
          onClick={onNewChat}
          icon={<AppIcon name="plus" size={16} color="currentColor" />}
        >
          New chat
        </Button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {status === 'loading' && items.length === 0 ? (
          <ConversationListSkeleton />
        ) : null}

        {sessionExpired ? (
          <p className="px-2 py-2 text-xs text-cp-muted">
            Your session has expired.{' '}
            <Link
              to="/login"
              className="text-cp-accent underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
            >
              Sign in
            </Link>
          </p>
        ) : null}

        {refreshFailed ? (
          <p className="px-2 py-2 text-xs text-cp-muted">
            Couldn't refresh
            <span aria-hidden="true"> · </span>
            <button
              type="button"
              className="text-cp-accent underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
              onClick={onRefresh}
            >
              Retry
            </button>
          </p>
        ) : null}

        {status === 'error' && !sessionExpired ? (
          <div className="px-2 py-3" role="alert">
            <p className="text-sm text-cp-loss">{error ?? 'Could not load conversations.'}</p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="mt-2 min-h-11"
              onClick={onRefresh}
            >
              Retry
            </Button>
          </div>
        ) : null}

        {status !== 'loading' && status !== 'error' && items.length === 0 ? (
          <p className="px-2 py-3 text-sm text-cp-muted">No conversations yet.</p>
        ) : null}

        {groups.map((group) => (
          <section key={group.id} aria-label={group.label} className="pt-2 first:pt-0">
            <h3 className="px-2.5 pb-1 pt-1 text-xs font-medium text-cp-muted">{group.label}</h3>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
            const active = item.id === activeId;
            const editing = editingId === item.id;
            return (
              <li key={item.id} className="rounded-cp">
                {editing ? (
                  <form
                    className="space-y-2 px-2 py-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void submitRename(item.id);
                    }}
                  >
                    <label className="block text-xs text-cp-muted" htmlFor={`rename-${item.id}`}>
                      Rename
                    </label>
                    <input
                      id={`rename-${item.id}`}
                      value={draft}
                      maxLength={CONVERSATION_TITLE_MAX}
                      onChange={(event) => setDraft(event.target.value)}
                      className="w-full min-h-11 rounded-cp border border-cp-border bg-cp-canvas px-2 text-sm text-cp-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
                    />
                    <p className="text-xs tabular-nums text-cp-muted">
                      {draft.trim().length}/{CONVERSATION_TITLE_MAX}
                    </p>
                    {rowError ? (
                      <p className="text-xs text-cp-loss" role="alert">
                        {rowError}
                      </p>
                    ) : null}
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" className="min-h-11" disabled={busyId === item.id}>
                        Save
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="min-h-11"
                        onClick={() => {
                          setEditingId(null);
                          setRowError(null);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div
                    className={`group flex items-center rounded-cp ${
                      active ? 'bg-cp-accent-soft' : 'hover:bg-cp-canvas'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpen(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className="min-h-11 min-w-0 flex-1 rounded-cp px-2.5 py-1.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
                    >
                      <span
                        className={`block truncate text-[13px] ${active ? 'font-medium text-cp-accent' : 'text-cp-text'}`}
                        title={item.title}
                      >
                        {item.title || 'Untitled chat'}
                      </span>
                      <span className="block text-[11px] tabular-nums text-cp-muted">
                        {formatConversationTime(item.updatedAt, now)}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Rename ${item.title}`}
                      onClick={() => startRename(item)}
                      className="inline-flex min-h-11 w-9 shrink-0 items-center justify-center rounded-cp text-cp-muted hover:text-cp-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 md:opacity-60 md:hover:opacity-100 md:focus-visible:opacity-100"
                    >
                      <AppIcon name="edit" size={14} color="currentColor" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${item.title}`}
                      onClick={() => {
                        setEditingId(null);
                        setRowError(null);
                        setPendingDeleteId(item.id);
                      }}
                      className="inline-flex min-h-11 w-9 shrink-0 items-center justify-center rounded-cp text-cp-muted hover:text-cp-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 md:opacity-60 md:hover:opacity-100 md:focus-visible:opacity-100"
                    >
                      <AppIcon name="trash" size={14} color="currentColor" />
                    </button>
                  </div>
                )}
                {pendingDeleteId === item.id && !editing ? (
                  <div className="px-2 pb-2">
                    <p className="text-xs text-cp-text">Delete this chat?</p>
                    {rowError ? (
                      <p className="mt-1 text-xs text-cp-loss" role="alert">
                        {rowError}
                      </p>
                    ) : null}
                    <div className="mt-2 flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        className="min-h-11"
                        disabled={busyId === item.id}
                        onClick={() => submitDelete(item.id)}
                      >
                        Delete
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="min-h-11"
                        onClick={() => {
                          setPendingDeleteId(null);
                          setRowError(null);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
              })}
            </ul>
          </section>
        ))}

        {hasMore && status !== 'loading' && status !== 'error' ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="mt-2 w-full min-h-11"
            disabled={status === 'loadingMore'}
            onClick={onLoadMore}
          >
            {status === 'loadingMore' ? 'Loading…' : 'Load more'}
          </Button>
        ) : null}

        {error && status === 'ready' ? (
          <p className="mt-2 px-2 text-xs text-cp-loss" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );

  if (onClose) {
    return (
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        onKeyDown={trapFocus}
        className={`flex h-full ${className}`}
      >
        {shell}
      </div>
    );
  }

  return (
    <nav aria-labelledby={headingId} className={`h-full ${className}`}>
      {shell}
    </nav>
  );
}
