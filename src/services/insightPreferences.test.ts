// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiRequest = vi.fn();
vi.mock('@/lib/api/client', () => ({
  apiRequest: (...a: unknown[]) => apiRequest(...a),
}));

import { ApiError } from '@/lib/api/errors';
import {
  INSIGHT_PREFERENCES_STORAGE_KEY,
  applyInsightPreferenceAction,
  getInsightPreferences,
  inverseInsightPreferenceAction,
  normalizeInsightPreferences,
  readLocalInsightPreferences,
  updateInsightPreference,
} from '@/services/insightPreferences';

describe('insight preferences service', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => apiRequest.mockReset());

  it('reads preferences from the server', async () => {
    apiRequest.mockResolvedValue({ dismissed: ['insight-1'], muted: ['concentration'] });
    const result = await getInsightPreferences();
    expect(apiRequest).toHaveBeenCalledWith('/insights/preferences', expect.objectContaining({}));
    expect(result).toEqual({
      preferences: { dismissed: ['insight-1'], muted: ['concentration'] },
      source: 'server',
    });
  });

  it('posts { action, key } and returns the server state', async () => {
    apiRequest.mockResolvedValue({ dismissed: [], muted: ['fx-exposure'] });
    const result = await updateInsightPreference('mute', 'fx-exposure');
    expect(apiRequest).toHaveBeenCalledWith(
      '/insights/preferences',
      expect.objectContaining({ method: 'POST', body: { action: 'mute', key: 'fx-exposure' } }),
    );
    expect(result.preferences.muted).toEqual(['fx-exposure']);
    expect(result.source).toBe('server');
  });

  it('falls back to localStorage when the endpoint is missing (404)', async () => {
    apiRequest.mockRejectedValue(new ApiError('Not found', { status: 404 }));
    expect((await getInsightPreferences()).source).toBe('local');

    await updateInsightPreference('dismiss', 'insight-9');
    const result = await updateInsightPreference('mute', 'big-purchase');
    expect(result).toEqual({
      preferences: { dismissed: ['insight-9'], muted: ['big-purchase'] },
      source: 'local',
    });
    expect((await getInsightPreferences()).preferences.dismissed).toEqual(['insight-9']);

    await updateInsightPreference('restore', 'insight-9');
    await updateInsightPreference('unmute', 'big-purchase');
    expect(readLocalInsightPreferences()).toEqual({ dismissed: [], muted: [] });
  });

  it('falls back to localStorage on a network failure', async () => {
    apiRequest.mockRejectedValue(new TypeError('Failed to fetch'));
    const result = await updateInsightPreference('dismiss', 'insight-2');
    expect(result.source).toBe('local');
    expect(JSON.parse(window.localStorage.getItem(INSIGHT_PREFERENCES_STORAGE_KEY) ?? '{}')).toEqual({
      dismissed: ['insight-2'],
      muted: [],
    });
  });

  it('throws other server errors so the caller can roll back', async () => {
    apiRequest.mockRejectedValue(new ApiError('Boom', { status: 500 }));
    await expect(updateInsightPreference('dismiss', 'insight-3')).rejects.toThrow('Boom');
    expect(readLocalInsightPreferences().dismissed).toEqual([]);
  });

  it('tolerates malformed payloads and stored values', async () => {
    expect(normalizeInsightPreferences(null)).toEqual({ dismissed: [], muted: [] });
    expect(normalizeInsightPreferences({ dismissed: ['a', 'a', 3, ''], muted: 'x' })).toEqual({
      dismissed: ['a'],
      muted: [],
    });
    window.localStorage.setItem(INSIGHT_PREFERENCES_STORAGE_KEY, '{not json');
    expect(readLocalInsightPreferences()).toEqual({ dismissed: [], muted: [] });
  });

  it('applies and inverts each action without duplicates', () => {
    const start = { dismissed: ['a'], muted: [] };
    expect(applyInsightPreferenceAction(start, 'dismiss', 'a')).toEqual(start);
    const muted = applyInsightPreferenceAction(start, 'mute', 'kind');
    expect(muted.muted).toEqual(['kind']);
    expect(applyInsightPreferenceAction(muted, inverseInsightPreferenceAction('mute'), 'kind')).toEqual(start);
    expect(inverseInsightPreferenceAction('dismiss')).toBe('restore');
  });
});
