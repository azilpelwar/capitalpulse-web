import { AppIcon } from '@/design/Icons';
import { Logo } from '@/design/Logo';
import { useDropdown } from '@/features/spending/useDropdown';

interface Account {
  id: string;
  label: string;
}

interface AccountFilterProps {
  accounts: readonly Account[];
  excluded: readonly string[];
  onChange: (excluded: readonly string[]) => void;
  institutionLogo: (label: string) => string | null | undefined;
}

/** A checkbox per account; the whole page follows it. At least one stays checked. */
export function AccountFilter({ accounts, excluded, onChange, institutionLogo }: AccountFilterProps) {
  const { open, toggle, root, trigger, onKeyDown } = useDropdown();
  const shown = accounts.filter((a) => !excluded.includes(a.id));

  if (accounts.length < 2) return null;
  const some = shown.length < accounts.length;

  return (
    <div
      ref={root}
      className="relative shrink-0"
      data-testid="account-filter"
      onKeyDown={onKeyDown}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className={`inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-cp border bg-cp-card px-3 text-[13px] font-medium transition-colors ${
          some ? 'border-cp-accent text-cp-accent' : 'border-cp-border text-cp-text hover:text-cp-accent'
        }`}
      >
        {some ? `${shown.length} of ${accounts.length} accounts` : 'All accounts'}
        <AppIcon name="chevronDown" size={12} color="currentColor" className={open ? 'rotate-180' : ''} />
      </button>
      {open ? (
        <div
          role="group"
          aria-label="Accounts on this page"
          className="absolute left-0 top-full z-30 mt-2 max-h-[60vh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-cp-md border border-cp-border bg-cp-card px-3 py-2 sm:left-auto sm:right-0"
        >
          {accounts.map((account) => {
            const on = !excluded.includes(account.id);
            return (
              <div key={account.id} className="flex items-center gap-2">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm text-cp-text">
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={on && shown.length === 1}
                    onChange={() => onChange(on ? [...excluded, account.id] : excluded.filter((id) => id !== account.id))}
                    className="h-4 w-4 shrink-0"
                  />
                  <Logo src={institutionLogo(account.label)} name={account.label} size="xs" />
                  <span className="min-w-0 break-words">{account.label}</span>
                </label>
                <button
                  type="button"
                  aria-label={`Only ${account.label}`}
                  onClick={() => onChange(accounts.filter((a) => a.id !== account.id).map((a) => a.id))}
                  className="min-h-10 min-w-10 shrink-0 text-[13px] font-medium text-cp-accent hover:underline"
                >
                  Only
                </button>
              </div>
            );
          })}
          <p className="m-0 border-t border-cp-border py-2 text-xs text-cp-muted">
            This only changes what this page shows. Your transactions stay as they are, and other pages still use every account.
            Remembered on this device.
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Says which accounts the page's figures are without. One line, however many there are. */
export function AccountsLeftOut({ accounts, excluded, onIncludeAll }: { accounts: readonly Account[]; excluded: readonly string[]; onIncludeAll: () => void }) {
  const names = accounts.filter((a) => excluded.includes(a.id)).map((a) => a.label);
  if (names.length === 0) return null;
  const list = names.join(', ');
  return (
    <p role="status" data-testid="accounts-left-out" className="m-0 flex min-w-0 items-center gap-2 text-[13px] text-cp-muted">
      <span className="min-w-0 truncate" title={list}>
        Hidden on this page: <span className="text-cp-text">{list}</span>
      </span>
      <button type="button" aria-label="Show all accounts" onClick={onIncludeAll} className="min-h-10 shrink-0 font-medium text-cp-accent hover:underline md:min-h-8">
        Show all
      </button>
    </p>
  );
}
