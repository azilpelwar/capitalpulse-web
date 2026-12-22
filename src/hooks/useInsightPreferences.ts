import { useEffect, useSyncExternalStore } from 'react';
import { getErrorMessage, isAbortError } from '@/lib/api/errors';
import {
  EMPTY_INSIGHT_PREFERENCES,
  applyInsightPreferenceAction,
  insightPreferencesService,
  inverseInsightPreferenceAction,
  readLocalInsightPreferences,
  type InsightPreferenceAction,
  type InsightPreferences,
} from '@/services/insightPreferences';

/**
 * One shared copy of the insight preferences for the whole app, so every
 * InsightList (Overview, Spending, ...) agrees and the list is fetched once.
 */
export interface InsightPreferencesState extends InsightPreferences {
  status: 'idle' | 'loading' | 'ready';
  /** Message of the last failed save (already rolled back); null otherwise. */
  error: string | null;
}

let state: InsightPreferencesState = { ...EMPTY_INSIGHT_PREFERENCES, status: 'idle', error: null };
let loadPromise: Promise<void> | null = null;
let pendingWrites = 0;
const listeners = new Set<() => void>();

function setState(next: Partial<InsightPreferencesState>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): InsightPreferencesState {
  return state;
}

/** Fetch once; later callers share the same request. */
export function loadInsightPreferences(): Promise<void> {
  if (loadPromise) return loadPromise;
  // Show this device's last known choices straight away so dismissed cards do not flash.
  setState({ ...readLocalInsightPreferences(), status: 'loading' });
  loadPromise = insightPreferencesService
    .get()
    .then(({ preferences }) => {
      // A save that started meanwhile already holds newer state.
      if (pendingWrites === 0) setState({ ...preferences });
      setState({ status: 'ready' });
    })
    .catch((error: unknown) => {
      if (isAbortError(error)) return;
      // Server error: keep the local copy so the cards still work.
      setState({ status: 'ready' });
    });
  return loadPromise;
}

/** Optimistic update: apply now, save, take the server's answer, roll back on failure. */
export async function changeInsightPreference(action: InsightPreferenceAction, key: string): Promise<boolean> {
  if (!key) return false;
  const applied = applyInsightPreferenceAction(state, action, key);
  // Nothing to undo later if the key was already in (or already out of) the list.
  const changed =
    applied.dismissed.length !== state.dismissed.length || applied.muted.length !== state.muted.length;
  setState({ ...applied, error: null });
  pendingWrites += 1;
  try {
    const { preferences } = await insightPreferencesService.update(action, key);
    pendingWrites -= 1;
    // With several saves in flight, only the last answer reflects all of them.
    if (pendingWrites === 0) setState({ ...preferences });
    return true;
  } catch (error: unknown) {
    pendingWrites -= 1;
    // Undo just this change; other optimistic changes made meanwhile stay.
    const rolledBack = changed
      ? applyInsightPreferenceAction(state, inverseInsightPreferenceAction(action), key)
      : state;
    setState({
      dismissed: rolledBack.dismissed,
      muted: rolledBack.muted,
      error: getErrorMessage(error, 'Could not save that. Please try again.'),
    });
    return false;
  }
}

/** Test helper: forget everything. */
export function resetInsightPreferencesStore(): void {
  state = { ...EMPTY_INSIGHT_PREFERENCES, status: 'idle', error: null };
  loadPromise = null;
  pendingWrites = 0;
  listeners.forEach((listener) => listener());
}

export interface UseInsightPreferencesResult extends InsightPreferencesState {
  /** Hide one insight (by its stable id). */
  dismiss: (insightId: string) => Promise<boolean>;
  /** Bring a dismissed insight back. */
  restore: (insightId: string) => Promise<boolean>;
  /** "Don't show this kind again" (by rule kind). */
  mute: (kind: string) => Promise<boolean>;
  unmute: (kind: string) => Promise<boolean>;
  isDismissed: (insightId: string) => boolean;
  isMuted: (kind: string) => boolean;
}

const dismiss = (id: string) => changeInsightPreference('dismiss', id);
const restore = (id: string) => changeInsightPreference('restore', id);
const mute = (kind: string) => changeInsightPreference('mute', kind);
const unmute = (kind: string) => changeInsightPreference('unmute', kind);

export function useInsightPreferences(): UseInsightPreferencesResult {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    void loadInsightPreferences();
  }, []);

  return {
    ...snapshot,
    dismiss,
    restore,
    mute,
    unmute,
    isDismissed: (id) => snapshot.dismissed.includes(id),
    isMuted: (kind) => snapshot.muted.includes(kind),
  };
}
