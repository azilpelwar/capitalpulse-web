import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const get = vi.fn();
const update = vi.fn();
vi.mock('@/services/insightPreferences', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/insightPreferences')>();
  return {
    ...actual,
    insightPreferencesService: {
      get: (...a: unknown[]) => get(...a),
      update: (...a: unknown[]) => update(...a),
    },
  };
});

import { resetInsightPreferencesStore, useInsightPreferences } from '@/hooks/useInsightPreferences';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useInsightPreferences', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetInsightPreferencesStore();
  });
  afterEach(() => {
    get.mockReset();
    update.mockReset();
  });

  it('loads the preferences once and shares them between hooks', async () => {
    get.mockResolvedValue({ preferences: { dismissed: ['a'], muted: ['kind-1'] }, source: 'server' });
    const first = renderHook(() => useInsightPreferences());
    const second = renderHook(() => useInsightPreferences());
    await waitFor(() => expect(first.result.current.status).toBe('ready'));
    expect(get).toHaveBeenCalledTimes(1);
    expect(first.result.current.isDismissed('a')).toBe(true);
    expect(second.result.current.isMuted('kind-1')).toBe(true);
  });

  it('updates optimistically, then takes the server answer', async () => {
    get.mockResolvedValue({ preferences: { dismissed: [], muted: [] }, source: 'server' });
    const pending = deferred<{ preferences: { dismissed: string[]; muted: string[] }; source: 'server' }>();
    update.mockReturnValue(pending.promise);
    const { result } = renderHook(() => useInsightPreferences());
    await waitFor(() => expect(result.current.status).toBe('ready'));

    let done!: Promise<boolean>;
    act(() => {
      done = result.current.dismiss('insight-1');
    });
    expect(result.current.dismissed).toEqual(['insight-1']);
    expect(update).toHaveBeenCalledWith('dismiss', 'insight-1');

    await act(async () => {
      pending.resolve({ preferences: { dismissed: ['insight-1', 'from-server'], muted: [] }, source: 'server' });
      await done;
    });
    expect(result.current.dismissed).toEqual(['insight-1', 'from-server']);
    expect(result.current.error).toBeNull();
  });

  it('rolls back and reports the error when the save fails', async () => {
    get.mockResolvedValue({ preferences: { dismissed: [], muted: ['kept'] }, source: 'server' });
    update.mockRejectedValue(new Error('Server said no'));
    const { result } = renderHook(() => useInsightPreferences());
    await waitFor(() => expect(result.current.status).toBe('ready'));

    let ok = true;
    await act(async () => {
      ok = await result.current.mute('concentration');
    });
    expect(ok).toBe(false);
    expect(result.current.muted).toEqual(['kept']);
    expect(result.current.error).toBe('Server said no');
  });

  it('does not un-mute something that was already muted when a repeat save fails', async () => {
    get.mockResolvedValue({ preferences: { dismissed: [], muted: ['kept'] }, source: 'server' });
    update.mockRejectedValue(new Error('nope'));
    const { result } = renderHook(() => useInsightPreferences());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      await result.current.mute('kept');
    });
    expect(result.current.muted).toEqual(['kept']);
  });

  it('still becomes ready when the first load fails', async () => {
    get.mockRejectedValue(new Error('500'));
    const { result } = renderHook(() => useInsightPreferences());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.dismissed).toEqual([]);
  });
});
