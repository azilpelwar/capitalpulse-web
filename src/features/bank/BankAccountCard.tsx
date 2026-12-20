import { AppIcon } from '@/design/Icons';
import type { BankAccount, BankAccountSource, BankAccountType } from '@/types/bank';
import { formatBankAmount, getCurrencySymbol } from '@/utils/currency';
import { formatAccountTypeLabel } from '@/utils/labels';

interface BankAccountCardProps {
  account: BankAccount;
  onClick?: (account: BankAccount) => void;
}

const BankAccountCard = ({ account, onClick }: BankAccountCardProps) => {
  const getAccountTypeLabel = (type: BankAccountType | (string & {})) => {
    const labels: Record<string, string> = {
      checking: 'Checking',
      savings: 'Savings',
      credit_card: 'Credit Card'
    };
    return labels[type] || formatAccountTypeLabel(type);
  };

  const getSourceBadge = (source: BankAccountSource | (string & {}) | undefined): { label: string } => {
    const badges: Record<string, { label: string }> = {
      email: { label: 'Email' },
      plaid: { label: 'Plaid' },
      manual: { label: 'Manual' }
    };
    const manual = { label: 'Manual' };
    return (source ? badges[source] : undefined) ?? manual;
  };

  const sourceBadge = getSourceBadge(account.source);

  return (
    <div
      onClick={() => onClick && onClick(account)}
      className="bg-cp-card rounded-cp-md border border-cp-border p-6 hover:border-primary-300 transition-colors cursor-pointer"
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-cp-canvas border border-cp-border rounded-cp flex items-center justify-center">
            <AppIcon name="bank" size={18} className="text-cp-muted" />
          </div>
          <div>
            <h3 className="font-medium text-cp-text tracking-tight">{account.bank_name}</h3>
            <p className="text-sm text-cp-muted">{getAccountTypeLabel(account.account_type)}</p>
          </div>
        </div>
        
        <span className="px-2.5 py-1 text-[11px] font-medium tracking-wide rounded-md border border-cp-border bg-cp-canvas text-cp-muted">
          {sourceBadge.label}
        </span>
      </div>

      {/* Balance */}
      <div className="mb-4">
        <p className="text-sm text-cp-muted mb-1">Current Balance</p>
        <p className="text-2xl font-medium text-cp-text tabular-nums tracking-tight">
          {getCurrencySymbol(account.currency)}{formatBankAmount(account.current_balance)}
        </p>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between text-xs text-cp-muted">
        {account.account_number_last4 && (
          <span className="tabular-nums">••••{account.account_number_last4}</span>
        )}
        
        {account.last_synced && (
          <div className="flex items-center gap-1">
            <AppIcon name="sync" size={12} />
            <span>
              Synced {new Date(account.last_synced).toLocaleDateString()}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export default BankAccountCard;
