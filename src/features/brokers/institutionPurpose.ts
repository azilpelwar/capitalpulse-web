import type { ConnectionPurpose, PlaidInstitution } from '@/types/broker';

/** Links from before the backend sent `purpose` are investment links. */
export function institutionPurpose(institution: PlaidInstitution): ConnectionPurpose {
  return institution.purpose ?? 'investments';
}
