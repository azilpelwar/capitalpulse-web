import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { SettingsRow, SettingsSection } from '@/features/settings/SettingsSection';
import { insightKindHint, insightKindLabel } from '@/features/settings/insightKindLabels';
import { useInsightPreferences } from '@/hooks/useInsightPreferences';

/**
 * Insight kinds the user chose not to see ("Don't show this kind again" on a
 * card), with a way to turn each back on, and one button to bring back the
 * single cards they dismissed.
 */
export function MutedInsightsSection() {
  const { muted, dismissed, status, error, unmute, restore } = useInsightPreferences();
  const [busyKind, setBusyKind] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreNote, setRestoreNote] = useState<string | null>(null);

  const turnOn = async (kind: string) => {
    setBusyKind(kind);
    setRestoreNote(null);
    await unmute(kind);
    setBusyKind(null);
  };

  const restoreAll = async () => {
    setRestoring(true);
    setRestoreNote(null);
    const ids = [...dismissed];
    let failed = 0;
    for (const id of ids) {
      // One at a time: the store rolls a failed one back and the rest still go through.
      const ok = await restore(id);
      if (!ok) failed += 1;
    }
    setRestoring(false);
    const done = ids.length - failed;
    if (failed === 0) setRestoreNote(`Restored ${done} insight${done === 1 ? '' : 's'}.`);
    else setRestoreNote(`Restored ${done} of ${ids.length}. Try again for the rest.`);
  };

  const loading = status !== 'ready';

  return (
    <SettingsSection
      id="insights"
      icon="mute"
      title="Muted insights"
      description="Kinds of insight you asked not to see. Turn one back on any time."
    >
      {loading && muted.length === 0 ? (
        <p role="status" className="border-t border-cp-border pt-4 text-sm text-cp-muted">
          Loading your insight choices…
        </p>
      ) : null}

      {!loading && muted.length === 0 ? (
        <p className="border-t border-cp-border pt-4 text-sm text-cp-muted" data-testid="muted-insights-empty">
          Nothing is muted. To stop seeing a kind of insight, open the menu on its card and choose "Don't show this
          kind again".
        </p>
      ) : null}

      {muted.length > 0 ? (
        <ul aria-label="Muted insight kinds" className="divide-y divide-cp-border rounded-cp border border-cp-border">
          {muted.map((kind) => {
            const label = insightKindLabel(kind);
            const hint = insightKindHint(kind);
            return (
              <li key={kind} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="break-words text-sm text-cp-text">{label}</p>
                  <p className="mt-0.5 text-xs text-cp-muted">{hint ?? 'Muted'}</p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-10 shrink-0"
                  loading={busyKind === kind}
                  disabled={busyKind !== null}
                  aria-label={`Show ${label} again`}
                  onClick={() => void turnOn(kind)}
                >
                  Show again
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-cp-loss">
          Couldn't save that change. Please try again.
        </p>
      ) : null}

      {dismissed.length > 0 || restoreNote ? (
        <div className={muted.length > 0 ? 'mt-4' : ''}>
          <SettingsRow
            title="Dismissed insights"
            description={
              dismissed.length > 0
                ? `You dismissed ${dismissed.length} insight${dismissed.length === 1 ? '' : 's'}. Restoring brings back the ones that still apply.`
                : 'No dismissed insights left.'
            }
          >
            {dismissed.length > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-10"
                loading={restoring}
                onClick={() => void restoreAll()}
              >
                Restore dismissed insights
              </Button>
            ) : null}
          </SettingsRow>
          {restoreNote ? (
            <p role="status" className="mt-2 text-[13px] text-cp-muted">
              {restoreNote}
            </p>
          ) : null}
        </div>
      ) : null}
    </SettingsSection>
  );
}
