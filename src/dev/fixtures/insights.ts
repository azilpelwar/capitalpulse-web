/**
 * In-memory insight preferences for the DEV preview, following the backend contract:
 *   GET  /insights/preferences                 -> { dismissed, muted }
 *   POST /insights/preferences { action, key } -> { dismissed, muted }
 * State lasts until the page reloads.
 */
import {
  applyInsightPreferenceAction,
  type InsightPreferenceAction,
  type InsightPreferences,
} from '@/services/insightPreferences';
import { json, type FixtureRequest } from '@/dev/fixtureFetch';

let preferences: InsightPreferences = { dismissed: [], muted: [] };

/** What the other fixtures read, as the backend reads the stored preferences. */
export const currentInsightPreferences = (): InsightPreferences => preferences;

const ACTIONS: readonly string[] = ['dismiss', 'mute', 'unmute', 'restore'];

let seeded = false;

export const insightPreferencesGetFixture = ({ scenario }: FixtureRequest): InsightPreferences => {
  // `?scenario=muted`: start with a few muted kinds (one unknown to the app) and dismissed cards,
  // for Settings > Muted insights.
  if (scenario === 'muted' && !seeded) {
    seeded = true;
    preferences = {
      dismissed: ['price_increase:rec_sample:2026-11-05', 'concentration:2026-12'],
      muted: ['renewal_due', 'fx_fee', 'weekend_spend_spike'],
    };
  }
  return preferences;
};

export function insightPreferencesPostFixture({ body }: FixtureRequest): unknown {
  const { action, key } = (body ?? {}) as { action?: string; key?: string };
  if (!action || !ACTIONS.includes(action) || typeof key !== 'string' || !key) {
    return json({ message: 'action and key are required' }, 400);
  }
  preferences = applyInsightPreferenceAction(preferences, action as InsightPreferenceAction, key);
  return preferences;
}
