import { useCallback, useEffect, useState } from 'react';
import { institutionsService } from '@/services/institutions';
import { toCatalog, type CatalogEntry } from './catalog';

/** Loaded once per page load and shared; the list rarely changes. */
let cached: Promise<CatalogEntry[]> | null = null;

/** The same list as a promise, for work that has to wait for it. */
export function loadCatalog(): Promise<CatalogEntry[]> {
  if (!cached) {
    cached = institutionsService.getInstitutions().then(toCatalog);
    cached.catch(() => {
      cached = null; // let a retry fetch again
    });
  }
  return cached;
}

/** Tests: forget the shared list. */
export function resetCatalogCache(): void {
  cached = null;
}

export function useCatalog(enabled = true): {
  entries: CatalogEntry[];
  loading: boolean;
  error: boolean;
  retry: () => void;
} {
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    loadCatalog().then(
      (list) => {
        if (!live) return;
        setEntries(list);
        setState('ready');
      },
      () => {
        if (live) setState('error');
      },
    );
    return () => {
      live = false;
    };
  }, [enabled, attempt]);

  const retry = useCallback(() => {
    setState('loading');
    setAttempt((n) => n + 1);
  }, []);

  return { entries, loading: state === 'loading', error: state === 'error', retry };
}
