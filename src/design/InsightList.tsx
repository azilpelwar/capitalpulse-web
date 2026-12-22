import { useState, type ReactNode } from 'react';
import { InsightCard } from '@/design/InsightCard';
import { visibleInsights, type Insight } from '@/design/insights';
import { useInsightPreferences } from '@/hooks/useInsightPreferences';

interface InsightListViewProps {
  insights: readonly Insight[];
  dismissed: readonly string[];
  muted: readonly string[];
  onDismiss: (insightId: string) => void;
  onMute: (kind: string) => void;
  /** Show at most this many cards. */
  max?: number;
  /** Rendered when nothing is left to show. Default: nothing. */
  empty?: ReactNode;
  ariaLabel?: string;
  className?: string;
  /**
   * 'cards': a grid of cards (default). 'rows': one card titled `title` with a
   * compact row per insight, "3 of 7" and a "Show all" switch for the rest.
   */
  variant?: 'cards' | 'rows';
  /** Heading of the 'rows' card. */
  title?: string;
}

/** Presentational list; `InsightList` wires it to the saved preferences. */
export function InsightListView({
  insights,
  dismissed,
  muted,
  onDismiss,
  onMute,
  max,
  empty = null,
  ariaLabel = 'Insights',
  className = '',
  variant = 'cards',
  title = 'Worth a look',
}: InsightListViewProps) {
  const [showAll, setShowAll] = useState(false);
  const all = visibleInsights(insights, { dismissed, muted });
  const capped = max === undefined ? all : all.slice(0, Math.max(0, max));
  const shown = variant === 'rows' && showAll ? all : capped;
  if (shown.length === 0) return <>{empty}</>;

  if (variant === 'rows') {
    const more = all.length - capped.length;
    return (
      <section
        aria-label={ariaLabel}
        className={`flex min-w-0 flex-col rounded-cp-md border border-cp-border bg-cp-card px-4 pb-1 pt-3 sm:px-5 ${className}`}
      >
        <div className="flex min-h-9 items-center justify-between gap-3">
          <h2 className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-2 text-base font-medium tracking-tight text-cp-text">
            <span className="whitespace-nowrap">{title}</span>
            <span className="whitespace-nowrap text-xs font-normal tabular-nums text-cp-muted" data-testid="insight-count">
              {shown.length} of {all.length}
            </span>
          </h2>
          {more > 0 && (
            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll((open) => !open)}
              className="inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-md bg-transparent text-[13px] font-medium text-cp-accent hover:underline md:min-h-8"
            >
              {showAll ? 'Show fewer' : 'Show all'}
            </button>
          )}
        </div>
        <div className="flex flex-col">
          {shown.map((insight) => (
            <InsightCard
              key={insight.id}
              variant="row"
              title={insight.title}
              sentence={insight.sentence}
              icon={insight.icon}
              action={insight.action}
              askAi={insight.askAi}
              ai={insight.ai}
              aiNote={insight.aiNote}
              onDismiss={() => onDismiss(insight.id)}
              onMute={() => onMute(insight.kind)}
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={ariaLabel}
      className={`grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr))] ${className}`}
    >
      {shown.map((insight) => (
        <InsightCard
          key={insight.id}
          title={insight.title}
          sentence={insight.sentence}
          icon={insight.icon}
          action={insight.action}
          askAi={insight.askAi}
          ai={insight.ai}
          aiNote={insight.aiNote}
          onDismiss={() => onDismiss(insight.id)}
          onMute={() => onMute(insight.kind)}
        />
      ))}
    </section>
  );
}

type InsightListProps = Omit<InsightListViewProps, 'dismissed' | 'muted' | 'onDismiss' | 'onMute'>;

/**
 * Insight cards minus the ones the user dismissed or muted. Dismiss and
 * "Don't show this kind again" are saved through `useInsightPreferences`
 * (server, with a localStorage fallback).
 */
export function InsightList(props: InsightListProps) {
  const preferences = useInsightPreferences();
  return (
    <InsightListView
      {...props}
      dismissed={preferences.dismissed}
      muted={preferences.muted}
      onDismiss={(id) => void preferences.dismiss(id)}
      onMute={(kind) => void preferences.mute(kind)}
    />
  );
}
