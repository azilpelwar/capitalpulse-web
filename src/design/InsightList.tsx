import type { ReactNode } from 'react';
import { InsightCard, type InsightAction } from '@/design/InsightCard';
import type { AppIconName } from '@/design/Icons';
import { useInsightPreferences } from '@/hooks/useInsightPreferences';

export interface Insight {
  /** Stable id of this insight; what "Dismiss" remembers. */
  id: string;
  /** Rule kind that produced it; what "Don't show this kind again" remembers. */
  kind: string;
  title: ReactNode;
  sentence: ReactNode;
  icon?: AppIconName;
  action?: InsightAction;
  /** Question for the "Ask AI" link. */
  askAi?: string;
}

/** Drop insights the user dismissed (by id) or muted (by kind). */
export function visibleInsights<T extends Pick<Insight, 'id' | 'kind'>>(
  insights: readonly T[],
  preferences: { dismissed: readonly string[]; muted: readonly string[] },
): T[] {
  const dismissed = new Set(preferences.dismissed);
  const muted = new Set(preferences.muted);
  return insights.filter((insight) => !dismissed.has(insight.id) && !muted.has(insight.kind));
}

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
}: InsightListViewProps) {
  const all = visibleInsights(insights, { dismissed, muted });
  const shown = max === undefined ? all : all.slice(0, Math.max(0, max));
  if (shown.length === 0) return <>{empty}</>;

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
