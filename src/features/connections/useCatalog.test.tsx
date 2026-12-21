import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { TEST_INSTITUTIONS } from './testCatalog';

const getInstitutions = vi.fn();
vi.mock('@/services/institutions', () => ({
  institutionsService: { getInstitutions: (...a: unknown[]) => getInstitutions(...a) },
}));

import { resetCatalogCache, useCatalog } from './useCatalog';

describe('useCatalog', () => {
  afterEach(() => {
    resetCatalogCache();
    getInstitutions.mockReset();
  });

  it('loads the list once and shares it', async () => {
    getInstitutions.mockResolvedValue(TEST_INSTITUTIONS);
    const a = renderHook(() => useCatalog());
    await waitFor(() => expect(a.result.current.loading).toBe(false));
    expect(a.result.current.entries.map((e) => e.id)).toContain('mbna');
    const b = renderHook(() => useCatalog());
    await waitFor(() => expect(b.result.current.entries.length).toBe(TEST_INSTITUTIONS.length));
    expect(getInstitutions).toHaveBeenCalledTimes(1);
  });

  it('reports an error and retries', async () => {
    getInstitutions.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(TEST_INSTITUTIONS);
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.entries).toEqual([]);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.entries.length).toBe(TEST_INSTITUTIONS.length));
    expect(result.current.error).toBe(false);
  });

  it('does not fetch while disabled (modal closed)', () => {
    renderHook(() => useCatalog(false));
    expect(getInstitutions).not.toHaveBeenCalled();
  });
});
