import { useState } from 'react';
import { AppIcon } from '@/design/Icons';
import { InsightListView } from '@/design/InsightList';
import { visibleInsights, type Insight } from '@/design/insights';
import { useInsightPreferences } from '@/hooks/useInsightPreferences';

const FIRST = 3;

/**
 * "Worth a look": insights from the spending flags, as cards or (in the side
 * rail) as rows in one card that shows three and keeps the rest behind "Show all". Dismiss hides one
 * fact (by flag id), "Don't show this kind again" mutes the rule (by kind);
 * both are saved through the shared insight preferences and can be undone
 * here until the page is left.
 */
export function WorthALook({ insights, variant = 'cards' }: { insights: readonly Insight[]; variant?: 'cards' | 'rows' }) {
  const preferences = useInsightPreferences();
  const [undo, setUndo] = useState<{ type: 'dismiss' | 'mute'; key: string }[]>([]);
  const [all, setAll] = useState(false);

  const visible = visibleInsights(insights, preferences);
  // Only offer to undo what is still hidden (a failed save rolls itself back).
  const undoable = undo.filter((entry) =>
    entry.type === 'dismiss' ? preferences.isDismissed(entry.key) : preferences.isMuted(entry.key),
  );
  if (visible.length === 0 && undoable.length === 0) return null;

  const restoreAll = () => {
    for (const entry of undoable) {
      if (entry.type === 'dismiss') void preferences.restore(entry.key);
      else void preferences.unmute(entry.key);
    }
    setUndo([]);
  };

  return (
    <section aria-labelledby="worth-a-look" className="min-w-0 scroll-mt-20" data-testid="worth-a-look">
      {variant === 'cards' ? (
        <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cp-accent-soft text-cp-accent"
          >
            <AppIcon name="spark" size={15} color="currentColor" />
          </span>
          <h2 id="worth-a-look" className="m-0 text-base font-medium tracking-tight text-cp-text">
            Worth a look
          </h2>
          <span className="text-[13px] text-cp-muted">Things that are easy to miss in a statement</span>
        </div>
      ) : (
        <h2 id="worth-a-look" className="sr-only">
          Worth a look
        </h2>
      )}

      <InsightListView
        insights={insights}
        dismissed={preferences.dismissed}
        muted={preferences.muted}
        max={all && variant === 'cards' ? undefined : FIRST}
        ariaLabel="Spending insights"
        variant={variant}
        className={variant === 'rows' ? undefined : 'lg:[grid-template-columns:repeat(3,minmax(0,1fr))]'}
        onDismiss={(id) => {
          setUndo((list) => [...list, { type: 'dismiss', key: id }]);
          void preferences.dismiss(id);
        }}
        onMute={(kind) => {
          setUndo((list) => [...list, { type: 'mute', key: kind }]);
          void preferences.mute(kind);
        }}
        empty={variant === 'rows' ? null : <p className="m-0 text-sm text-cp-muted">Nothing left to look at.</p>}
      />

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-cp-muted">
        {variant === 'cards' && visible.length > FIRST ? (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll((v) => !v)}
            className="min-h-10 rounded-md bg-transparent px-1 font-medium text-cp-accent hover:underline"
          >
            {all ? 'Show fewer' : `Show all ${visible.length}`}
          </button>
        ) : null}
        {undoable.length > 0 ? (
          <p className="m-0" role="status">
            {undoable.length} hidden. A dismissed item will not come back for the same charge.{' '}
            <button
              type="button"
              onClick={restoreAll}
              className="min-h-10 rounded-md bg-transparent px-1 font-medium text-cp-accent hover:underline"
            >
              Undo
            </button>
          </p>
        ) : null}
        {preferences.error ? (
          <p className="m-0 text-cp-loss" role="alert">
            {preferences.error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
