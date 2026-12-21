/** Add connection list (backend `institutions` table, docs/INSTITUTIONS.md). */
import { apiRequest } from '@/lib/api/client';
import type { ApiInstitution } from '@/features/connections/catalog';

export async function getInstitutions(signal?: AbortSignal): Promise<ApiInstitution[]> {
  const res = await apiRequest<{ institutions: ApiInstitution[] }>('/connections/catalog', {
    signal,
    fallbackMessage: "Couldn't load the list of banks",
  });
  if (!res) throw new Error("Couldn't load the list of banks");
  return res.institutions;
}

export const institutionsService = { getInstitutions };
