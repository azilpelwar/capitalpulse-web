import { AppIcon } from '@/design/Icons';

interface ChangeNoteProps {
  text: string;
  failed?: boolean;
  canUndo: boolean;
  busy: boolean;
  onUndo: () => void;
  onClose: () => void;
}

/** What a change did, in reach until the next one, with a way back. */
export function ChangeNote({ text, failed = false, canUndo, busy, onUndo, onClose }: ChangeNoteProps) {
  return (
    <div
      data-testid="change-note"
      className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex items-center gap-3 rounded-cp-md border border-cp-border bg-cp-card py-1 pl-4 pr-1 shadow-lg md:bottom-4"
    >
      <p role={failed ? 'alert' : 'status'} className={`m-0 min-w-0 flex-1 text-sm ${failed ? 'text-cp-loss' : 'text-cp-text'}`}>
        {text}
      </p>
      {canUndo ? (
        <button type="button" disabled={busy} onClick={onUndo} className="min-h-10 shrink-0 text-sm font-medium text-cp-accent hover:underline disabled:opacity-50">
          {busy ? 'Undoing…' : 'Undo'}
        </button>
      ) : null}
      <button type="button" aria-label="Close this message" onClick={onClose} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-cp text-cp-muted hover:text-cp-text">
        <AppIcon name="close" size={14} color="currentColor" />
      </button>
    </div>
  );
}
