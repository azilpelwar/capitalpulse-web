import { useEffect, useState } from 'react';
import { AppIcon } from '@/design/Icons';
import {
  ACCOUNT_DELETED_EVENT,
  clearAccountDeleted,
  readAccountDeleted,
  type AccountDeletedNote,
} from '@/features/settings/accountDeleted';

/**
 * Short confirmation after "Delete my account": shown once on the page the
 * user lands on after sign-out (the public homepage). Mounted at the app root.
 */
export function AccountDeletedNotice() {
  const [note, setNote] = useState<AccountDeletedNote | null>(() => readAccountDeleted());

  useEffect(() => {
    const onDeleted = (event: Event) => {
      const detail = (event as CustomEvent<AccountDeletedNote>).detail;
      setNote(detail ?? readAccountDeleted());
    };
    window.addEventListener(ACCOUNT_DELETED_EVENT, onDeleted);
    return () => window.removeEventListener(ACCOUNT_DELETED_EVENT, onDeleted);
  }, []);

  if (!note) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
      <div
        role="status"
        data-testid="account-deleted-notice"
        className="pointer-events-auto flex w-full max-w-[520px] items-start gap-3 rounded-cp-md border border-cp-border bg-cp-card p-4 text-cp-text"
      >
        <span
          aria-hidden
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cp-accent-soft text-cp-accent"
        >
          <AppIcon name="check" size={14} color="currentColor" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Your account and data were deleted.</p>
          <p className="mt-0.5 text-[13px] text-cp-muted">
            {note.identityDeleted
              ? 'You have been signed out. Thank you for trying CapitalPulse.'
              : 'You have been signed out. Your sign-in will be removed shortly.'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => {
            clearAccountDeleted();
            setNote(null);
          }}
          className="-mr-1 -mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-cp text-cp-muted hover:text-cp-text focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
        >
          <AppIcon name="close" size={16} color="currentColor" />
        </button>
      </div>
    </div>
  );
}
