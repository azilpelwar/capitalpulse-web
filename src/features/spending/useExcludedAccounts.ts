/**
 * Accounts left out of the Spending page. What is stored is the ones left OUT,
 * so an account linked later counts by default. Remembered on this device.
 */
import { useCallback, useState } from 'react';

const STORAGE_KEY = 'cp-spending-accounts-left-out';

function read(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function useExcludedAccounts(): [readonly string[], (ids: readonly string[]) => void] {
  const [excluded, setExcluded] = useState<readonly string[]>(read);
  const save = useCallback((ids: readonly string[]) => {
    setExcluded(ids);
    try {
      if (ids.length === 0) window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // Storage is off: the choice lasts until the page is left.
    }
  }, []);
  return [excluded, save];
}
