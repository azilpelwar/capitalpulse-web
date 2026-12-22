import { useMemo } from 'react';
import { useCatalog } from '@/features/connections/useCatalog';

/** Compare names without regard to case or spacing. */
const normKey = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export type InstitutionLogoLookup = (institution: string | null | undefined) => string | undefined;

/**
 * Shared by Holdings and Overview.
 * Institution logos from the connections catalog (`GET /connections/catalog`),
 * looked up by institution name or alias. A secondary request: while it loads,
 * or if it fails, every lookup is undefined and `Logo` shows the initial.
 */
export function useInstitutionLogos(): InstitutionLogoLookup {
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
