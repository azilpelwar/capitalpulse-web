import { useCurrency } from '@/contexts/useCurrency';
import { Segmented } from '@/design/Segmented';
import { SettingsRow, SettingsSection } from '@/features/settings/SettingsSection';
import { SUPPORTED_CURRENCY_OPTIONS } from '@/utils/currency';

/**
 * Default currency for the app. Overview totals, charts and AI chat answers start in it.
 * Saved on this device. Pages with a currency switch can still show another currency.
 */
export function CurrencySection() {
  const { defaultCurrency, setDefaultCurrency } = useCurrency();

  return (
    <SettingsSection id="currency" icon="dollar" title="Currency" description="One default for the whole app">
      <SettingsRow
        title="Default currency"
        description="Totals, charts and AI chat answers use this currency. You can still switch currency on a page or ask the assistant for another one."
      >
        <Segmented
          ariaLabel="Default currency"
          options={SUPPORTED_CURRENCY_OPTIONS.map((option) => ({
            value: option.code,
            label: `${option.symbol} ${option.code}`,
            ariaLabel: `${option.symbol} ${option.code}, ${option.name}`,
          }))}
          value={defaultCurrency}
          onChange={setDefaultCurrency}
          className="[&>button]:min-h-10"
        />
      </SettingsRow>
    </SettingsSection>
  );
}
