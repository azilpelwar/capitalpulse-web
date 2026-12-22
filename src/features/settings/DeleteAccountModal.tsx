import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import {
  DELETE_COMMENT_MAX,
  DELETE_CONFIRM_WORD,
  accountErrorMessage,
  type DeleteAccountRequest,
  type DeleteReasonCode,
} from '@/services/account';
import { DELETE_REASONS } from '@/features/settings/deleteReasons';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface DeleteAccountModalProps {
  open: boolean;
  /** "Keep my account", Escape or the backdrop. Not called while the request runs. */
  onClose: () => void;
  /**
   * Does the deletion and everything after it (sign-out, leaving the page).
   * Rejects when the account was not deleted; the dialog stays open and says why.
   */
  onDelete: (request: DeleteAccountRequest) => Promise<void>;
}

/**
 * "Delete your account and data?": what goes, an optional reason, then the
 * typed confirmation. Modal: focus stays inside, Escape closes, and nothing
 * closes it while the request is running.
 */
export function DeleteAccountModal({ open, onClose, onDelete }: DeleteAccountModalProps) {
  if (!open) return null;
  return createPortal(<DeleteAccountDialog onClose={onClose} onDelete={onDelete} />, document.body);
}

function DeleteAccountDialog({ onClose, onDelete }: Omit<DeleteAccountModalProps, 'open'>) {
  const titleId = useId();
  const descriptionId = useId();
  const reasonLabelId = useId();
  const commentId = useId();
  const counterId = useId();
  const confirmId = useId();
  const confirmHintId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [reason, setReason] = useState<DeleteReasonCode | null>(null);
  const [comment, setComment] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const errorRef = useRef<HTMLParagraphElement | null>(null);

  // On a phone the dialog scrolls inside itself: bring a new error into view.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [error]);

  const matches = typed.trim() === DELETE_CONFIRM_WORD;

  // Focus moves into the dialog and goes back to where it was on close.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus();
    return () => {
      previous?.focus();
    };
  }, []);

  // The page behind does not scroll while the dialog is open.
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  // Escape closes, except while the request is running.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (!busyRef.current) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const trapFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (node) => node.offsetParent !== null || node === document.activeElement,
    );
    if (items.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const close = () => {
    if (!busyRef.current) onClose();
  };

  const submit = async () => {
    if (!matches || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await onDelete({ reason: reason ?? undefined, comment: comment.trim() || undefined });
      // Success: the caller signs out and leaves the page; keep the dialog locked meanwhile.
    } catch (caught: unknown) {
      busyRef.current = false;
      setBusy(false);
      setError(accountErrorMessage(caught, 'delete'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-3 sm:p-4"
      data-testid="delete-account-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={busy}
        tabIndex={-1}
        onKeyDown={trapFocus}
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[560px] flex-col gap-4 overflow-y-auto overscroll-contain rounded-cp-md border border-cp-border bg-cp-card p-5 text-cp-text focus:outline-none sm:max-h-[calc(100dvh-2rem)] sm:p-6"
      >
        <div>
          <h2 id={titleId} className="text-lg font-medium tracking-tight">
            Delete your account and data?
          </h2>
          <p id={descriptionId} className="mt-1 text-[13px] text-cp-muted">
            This removes your holdings, spending, connections and memories, and disconnects every bank, broker and
            Gmail link. It cannot be undone.
          </p>
        </div>

        <div>
          <p id={reasonLabelId} className="text-sm font-medium">
            Before you go, why are you leaving? <span className="font-normal text-cp-muted">Optional</span>
          </p>
          <p className="mt-0.5 text-[13px] text-cp-muted">
            You can skip this. It only helps us fix what did not work.
          </p>
        </div>

        <div role="group" aria-labelledby={reasonLabelId} className="flex flex-wrap gap-2">
          {DELETE_REASONS.map((option) => {
            const selected = reason === option.code;
            return (
              <button
                key={option.code}
                type="button"
                aria-pressed={selected}
                disabled={busy}
                onClick={() => setReason(selected ? null : option.code)}
                className={`inline-flex min-h-10 items-center rounded-full border px-3 text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 disabled:cursor-not-allowed disabled:opacity-60 ${
                  selected
                    ? 'border-transparent bg-cp-accent-soft text-cp-accent'
                    : 'border-cp-border bg-cp-card text-cp-muted hover:text-cp-text'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div>
          <label htmlFor={commentId} className="sr-only">
            Anything else you want us to know (optional)
          </label>
          <textarea
            id={commentId}
            value={comment}
            maxLength={DELETE_COMMENT_MAX}
            rows={3}
            disabled={busy}
            placeholder="Anything else you want us to know"
            aria-describedby={counterId}
            onChange={(event) => setComment(event.target.value.slice(0, DELETE_COMMENT_MAX))}
            className="block min-h-16 w-full resize-y rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 text-base text-cp-text placeholder:text-cp-muted focus:border-cp-accent focus:outline-none focus:ring-2 focus:ring-primary-300 disabled:opacity-60 sm:text-sm"
          />
          <p id={counterId} className="mt-1 text-right text-xs tabular-nums text-cp-muted">
            <span aria-hidden="true">
              {comment.length} / {DELETE_COMMENT_MAX}
            </span>
            <span className="sr-only">
              {comment.length} of {DELETE_COMMENT_MAX} characters
            </span>
          </p>
        </div>

        {busy ? (
          <p role="status" className="text-[13px] text-cp-muted">
            Deleting your account and data. Keep this page open; it can take a moment.
          </p>
        ) : null}

        {error ? (
          <p ref={errorRef} role="alert" className="rounded-cp border border-cp-loss-border bg-cp-loss-soft px-3 py-2 text-[13px] text-cp-text">
            {error}
          </p>
        ) : null}

        <form
          className="border-t border-cp-border pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label htmlFor={confirmId} className="mb-1.5 block text-[13px] font-medium text-cp-muted">
            Type {DELETE_CONFIRM_WORD} to confirm
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id={confirmId}
              type="text"
              value={typed}
              disabled={busy}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-describedby={confirmHintId}
              onChange={(event) => setTyped(event.target.value)}
              className="min-h-10 w-full rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 text-base text-cp-text focus:border-cp-accent focus:outline-none focus:ring-2 focus:ring-primary-300 disabled:opacity-60 sm:w-[150px] sm:text-sm"
            />
            <span className="hidden flex-1 sm:block" />
            <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
              <Button type="button" variant="secondary" size="sm" className="min-h-10" disabled={busy} onClick={close}>
                Keep my account
              </Button>
              <button
                type="submit"
                disabled={!matches || busy}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-cp border border-cp-loss px-3 py-2 text-sm font-medium text-cp-loss transition-colors hover:bg-cp-loss-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 disabled:cursor-not-allowed disabled:border-cp-border disabled:text-cp-muted disabled:opacity-60 disabled:hover:bg-transparent"
              >
                {busy ? (
                  <span
                    aria-hidden
                    className="h-4 w-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
                  />
                ) : null}
                {busy ? 'Deleting…' : 'Delete everything'}
              </button>
            </div>
          </div>
          <p id={confirmHintId} className="sr-only">
            The Delete everything button turns on when the box holds the word {DELETE_CONFIRM_WORD} in capitals.
          </p>
        </form>

      </div>
    </div>
  );
}
