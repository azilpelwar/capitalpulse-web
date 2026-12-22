/**
 * Insight preferences: which insight cards the user dismissed, and which
 * kinds of insight they muted ("Don't show this kind again").
 *
 * Backend contract:
 *   GET  /insights/preferences                 -> { dismissed: string[], muted: string[] }
 *   POST /insights/preferences { action, key } -> { dismissed: string[], muted: string[] }
 * `dismissed` holds stable insight ids, `muted` holds rule kinds.
 *
 * If the endpoint is not there (404) or cannot be reached (network), the same
 * operations run against localStorage so the cards still work on this device.
 * Any other server error is thrown so the caller can roll back.
 */
import { apiRequest } from '@/lib/api/client';
import { isAbortError, isApiError } from '@/lib/api/errors';

export type InsightPreferenceAction = 'dismiss' | 'mute' | 'unmute' | 'restore';

export interface InsightPreferences {
  /** Stable insight ids the user dismissed. */
  dismissed: string[];
  /** Rule kinds the user muted. */
  muted: string[];
}

export const INSIGHT_PREFERENCES_PATH = '/insights/preferences';
export const INSIGHT_PREFERENCES_STORAGE_KEY = 'cp-insight-preferences';

export const EMPTY_INSIGHT_PREFERENCES: InsightPreferences = { dismissed: [], muted: [] };

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0))];
}

/** Coerce anything (API JSON, stored JSON) into a well-formed preferences object. */
export function normalizeInsightPreferences(value: unknown): InsightPreferences {
  const record = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  return { dismissed: stringList(record.dismissed), muted: stringList(record.muted) };
}

/** Pure reducer shared by the optimistic UI update and the local fallback. */
export function applyInsightPreferenceAction(
  prefs: InsightPreferences,
  action: InsightPreferenceAction,
  key: string,
): InsightPreferences {
  const add = (list: string[]) => (list.includes(key) ? list : [...list, key]);
  const remove = (list: string[]) => list.filter((item) => item !== key);
  switch (action) {
    case 'dismiss':
      return { ...prefs, dismissed: add(prefs.dismissed) };
    case 'restore':
      return { ...prefs, dismissed: remove(prefs.dismissed) };
    case 'mute':
      return { ...prefs, muted: add(prefs.muted) };
    case 'unmute':
      return { ...prefs, muted: remove(prefs.muted) };
    default:
      return prefs;
  }
}

/** The action that undoes `action` (used to roll back a failed optimistic update). */
export function inverseInsightPreferenceAction(action: InsightPreferenceAction): InsightPreferenceAction {
  const inverse: Record<InsightPreferenceAction, InsightPreferenceAction> = {
    dismiss: 'restore',
    restore: 'dismiss',
    mute: 'unmute',
    unmute: 'mute',
  };
  return inverse[action];
}

export function readLocalInsightPreferences(): InsightPreferences {
  try {
    const raw = window.localStorage.getItem(INSIGHT_PREFERENCES_STORAGE_KEY);
    return raw ? normalizeInsightPreferences(JSON.parse(raw)) : { ...EMPTY_INSIGHT_PREFERENCES };
  } catch {
    return { ...EMPTY_INSIGHT_PREFERENCES };
  }
}

function writeLocalInsightPreferences(prefs: InsightPreferences): void {
  try {
    window.localStorage.setItem(INSIGHT_PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Blocked storage: the choice lasts for this page view only.
  }
}

/** Endpoint missing (404) or unreachable (network, auth not ready): use this device's storage. */
export function isInsightEndpointUnavailable(error: unknown): boolean {
  if (isAbortError(error)) return false;
  if (isApiError(error)) return error.status === 404;
  return true;
}

export interface InsightPreferencesResult {
  preferences: InsightPreferences;
  /** `local` when the server endpoint was unavailable and localStorage answered instead. */
  source: 'server' | 'local';
}

export async function getInsightPreferences(signal?: AbortSignal): Promise<InsightPreferencesResult> {
  try {
    const res = await apiRequest<InsightPreferences>(INSIGHT_PREFERENCES_PATH, {
      signal,
      fallbackMessage: 'Failed to load insight preferences',
    });
    const preferences = normalizeInsightPreferences(res);
    writeLocalInsightPreferences(preferences);
    return { preferences, source: 'server' };
  } catch (error: unknown) {
    if (!isInsightEndpointUnavailable(error)) throw error;
    return { preferences: readLocalInsightPreferences(), source: 'local' };
  }
}

export async function updateInsightPreference(
  action: InsightPreferenceAction,
  key: string,
): Promise<InsightPreferencesResult> {
  try {
    const res = await apiRequest<InsightPreferences>(INSIGHT_PREFERENCES_PATH, {
      method: 'POST',
      body: { action, key },
      fallbackMessage: 'Failed to save insight preference',
    });
    const preferences = normalizeInsightPreferences(res);
    writeLocalInsightPreferences(preferences);
    return { preferences, source: 'server' };
  } catch (error: unknown) {
    if (!isInsightEndpointUnavailable(error)) throw error;
    const preferences = applyInsightPreferenceAction(readLocalInsightPreferences(), action, key);
    writeLocalInsightPreferences(preferences);
    return { preferences, source: 'local' };
  }
}

export const insightPreferencesService = {
  get: getInsightPreferences,
  update: updateInsightPreference,
};
