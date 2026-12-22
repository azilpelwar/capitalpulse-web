import type { ChangeEvent } from 'react';
import { AppIcon } from '@/design/Icons';
import { useCurrency } from '@/contexts/useCurrency';
import type { CurrencyCode } from '@/types/currency';
import { isCurrencyCode, SUPPORTED_CURRENCY_OPTIONS } from '@/utils/currency';

interface CurrencySwitchProps {
  className?: string;
  value: CurrencyCode;
  onChange: (c: CurrencyCode) => void;
  /** Accessible name; says which view the switch changes. */
  label?: string;
  /** Just the select, no leading icon: for a busy header row. */
  compact?: boolean;
}

/** Per-page currency switch. It never changes the default currency (Settings). */
const CurrencySwitch = ({ className = '', value, onChange, label = 'Display currency', compact = false }: CurrencySwitchProps) => {
  const { isLoadingRates } = useCurrency();

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (isCurrencyCode(next)) {
      onChange(next);
    }
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {!compact && <AppIcon name="exchange" color="var(--cp-text-muted)" size={16} />}
      <select
        title={compact ? label : undefined}
        value={value}
        onChange={handleChange}
        disabled={isLoadingRates}
        aria-label={label}
        className="
          pl-3 pr-8 py-1.5
          border border-cp-border rounded-cp
          bg-cp-card text-cp-text text-sm font-medium
          hover:border-cp-border-strong focus:outline-none focus:border-cp-accent
          disabled:opacity-50 disabled:cursor-not-allowed
          transition-colors duration-200
        "
      >
        {SUPPORTED_CURRENCY_OPTIONS.map((currency) => (
          <option key={currency.code} value={currency.code}>
            {currency.symbol} {currency.code}
          </option>
        ))}
      </select>
      {isLoadingRates && <span className="text-xs text-cp-muted">Loading rates...</span>}
    </div>
  );
};

export default CurrencySwitch;
