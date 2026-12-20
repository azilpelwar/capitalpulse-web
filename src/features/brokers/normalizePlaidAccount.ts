import type { PlaidAccount } from '@/types/broker';
import { fixAcronymCasing } from '@/utils/labels';

/** Friendly names for the bank account types the backend stores. */
const TYPE_LABELS: Record<string, string> = {
  credit_card: 'credit card',
  checking: 'chequing',
  savings: 'savings',
};

/** Normalize Plaid account display fields (extracted from PlaidInstitutions). */
export function normalizePlaidAccount(account: PlaidAccount): {
  name: string;
  type: string | null;
  mask?: string;
} {
  const name =
    account.name ||
    account.official_name ||
    account.account_name ||
    account.accountName ||
    account.display_name ||
    'Account';

  // Don't show "Unknown" — omit if not available (pre-R3 behaviour)
  const rawType =
    account.type ||
    account.account_type ||
    account.accountType ||
    account.subtype ||
    null;
  const type = rawType ? (TYPE_LABELS[rawType] ?? fixAcronymCasing(rawType)) : null;

  return { name, type, mask: account.mask };
}
