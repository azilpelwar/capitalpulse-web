import { useEffect, useState } from 'react';
import {
  cachedPublicInstitutions,
  getPublicInstitutions,
  type PublicInstitution,
} from '@/services/publicInstitutions';

/**
 * Institutions for the public "Connects to" row. Null while loading, on any
 * error (including a backend without the endpoint) and for an empty list:
 * the caller then shows its built-in names.
 */
export function usePublicInstitutions(): PublicInstitution[] | null {
  const [list, setList] = useState<PublicInstitution[] | null>(cachedPublicInstitutions);

  useEffect(() => {
    if (list) return undefined;
    let live = true;
    getPublicInstitutions()
      .then((loaded) => {
        if (live) setList(loaded);
      })
      .catch(() => {
        // Row keeps its built-in names.
      });
    return () => {
      live = false;
    };
  }, [list]);

  return list && list.length > 0 ? list : null;
}
