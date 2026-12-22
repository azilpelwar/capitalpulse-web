import { useMemo } from 'react';
import { useCatalog } from '@/features/connections/useCatalog';
import { normKey } from '@/features/portfolio/holdingsModel';

/**
 * Institution logos from the connections catalog (`GET /connections/catalog`),
 * looked up by institution name or alias. A secondary request: while it loads,
 * or if it fails, every lookup is undefined and `Logo` shows the initial.
 */
export function useInstitutionLogos(): (institution: string | null | undefined) => string | undefined {
  const { entries } = useCatalog();
  return useMemo(() => {
    const byName = new Map<string, string>();
    for (const entry of entries) {
      if (!entry.logoUrl) continue;
      for (const name of [entry.name, entry.id, ...(entry.aliases ?? [])]) {
        const key = normKey(name);
        if (key && !byName.has(key)) byName.set(key, entry.logoUrl);
      }
    }
    return (institution) => byName.get(normKey(institution));
  }, [entries]);
}
