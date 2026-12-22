/**
 * Institutions shown on the public pages ("Connects to"): `GET /public/institutions`.
 * No sign-in, no auth header. The list is kept in memory for the session.
 */
import { apiRequest } from '@/lib/api/client';

export interface PublicInstitution {
  name: string;
  logoUrl: string | null;
}

/** Keep well-formed rows only, one per name. Anything else in the response is ignored. */
export function parsePublicInstitutions(body: unknown): PublicInstitution[] {
  const rows = (body as { institutions?: unknown } | null | undefined)?.institutions;
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const list: PublicInstitution[] = [];
  for (const row of rows as unknown[]) {
    if (row == null || typeof row !== 'object') continue;
    const { name, logoUrl } = row as { name?: unknown; logoUrl?: unknown };
    if (typeof name !== 'string') continue;
    const clean = name.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    list.push({ name: clean, logoUrl: typeof logoUrl === 'string' && logoUrl ? logoUrl : null });
  }
  return list;
}

let cached: PublicInstitution[] | null = null;
let pending: Promise<PublicInstitution[]> | null = null;

/** The list already loaded this session, or null. */
export function cachedPublicInstitutions(): PublicInstitution[] | null {
  return cached;
}

/** Loads once per session; a failed load is not kept, so the next page tries again. */
export function getPublicInstitutions(): Promise<PublicInstitution[]> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = apiRequest<unknown>('/public/institutions', {
      skipAuth: true,
      fallbackMessage: "Couldn't load the list of institutions",
    })
      .then((body) => {
        cached = parsePublicInstitutions(body);
        return cached;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

/** Tests only. */
export function resetPublicInstitutionsCache(): void {
  cached = null;
  pending = null;
}
