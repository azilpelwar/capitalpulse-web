import { useCurrency } from '@/contexts/useCurrency';
import { SUPPORTED_CURRENCY_OPTIONS } from '@/utils/currency';

/**
 * Default currency for the app. Overview totals, charts and AI chat answers start in it.
 * Saved on this device. Pages with a currency switch can still show another currency.
 */
export function CurrencySection() {
  const { defaultCurrency, setDefaultCurrency } = useCurrency();

  return (
    <div className="bg-cp-card border border-cp-border rounded-cp-md p-6">
      <h2 className="text-xl font-medium text-cp-text tracking-tight mb-6">Currency</h2>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-medium text-cp-text">Default currency</h3>
          <p className="text-sm text-cp-muted mt-1">
            Totals, charts and AI chat answers use this currency. You can still switch currency on a page or ask
            the assistant for another one.
          </p>
        </div>
        <div
          role="radiogroup"
          aria-label="Default currency"
          className="inline-flex shrink-0 rounded-cp border border-cp-border p-0.5"
        >
          {SUPPORTED_CURRENCY_OPTIONS.map((option) => {
            const active = defaultCurrency === option.code;
            return (
              <button
                key={option.code}
                type="button"
                role="radio"
                aria-checked={active}
                title={option.name}
                onClick={() => setDefaultCurrency(option.code)}
                className={`px-3 py-1.5 rounded-cp text-sm font-medium transition-colors ${
                  active ? 'bg-cp-accent-soft text-cp-accent' : 'text-cp-muted hover:text-cp-text'
                }`}
              >
                {option.symbol} {option.code}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
