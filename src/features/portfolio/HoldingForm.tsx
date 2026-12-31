import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { usePalette } from '@/contexts/useTheme';
import { useCatalog } from '@/features/connections/useCatalog';
import type { CurrencyCode } from '@/types/currency';
import { isCurrencyCode } from '@/utils/currency';
import type { Holding, HoldingInput } from '@/types/portfolio';

interface FormDataState {
  symbol: string;
  companyName: string;
  shares: string;
  averagePurchasePrice: string;
  currency: CurrencyCode;
  broker: string;
  notes: string;
}

type FormErrorKey = 'symbol' | 'shares' | 'averagePurchasePrice';

interface HoldingFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (h: HoldingInput) => void | Promise<void>;
  isLoading?: boolean;
  mode?: 'add' | 'edit';
  initialValues?: Holding | null;
}

const INITIAL_FORM: FormDataState = {
  symbol: '',
  companyName: '',
  shares: '',
  averagePurchasePrice: '',
  currency: 'USD',
  broker: 'Manual',
  notes: '',
};

function holdingToForm(holding: Holding): FormDataState {
  return {
    symbol: holding.symbol || '',
    companyName: holding.companyName || holding.name || '',
    shares: holding.shares != null ? String(holding.shares) : '',
    averagePurchasePrice:
      holding.averagePurchasePrice != null ? String(holding.averagePurchasePrice) : '',
    currency: isCurrencyCode(holding.currency) ? holding.currency : 'USD',
    broker: holding.broker || 'Manual',
    notes: holding.notes || '',
  };
}

function formSeedFromProps(
  isOpen: boolean,
  isEdit: boolean,
  initialValues: Holding | null | undefined,
): FormDataState {
  if (isOpen && isEdit && initialValues) {
    return holdingToForm(initialValues);
  }
  return { ...INITIAL_FORM };
}

const HoldingForm = ({
  isOpen,
  onClose,
  onSubmit,
  isLoading,
  mode = 'add',
  initialValues = null,
}: HoldingFormProps) => {
  const isEdit = mode === 'edit';
  const [formData, setFormData] = useState<FormDataState>(() =>
    formSeedFromProps(isOpen, isEdit, initialValues),
  );
  const [errors, setErrors] = useState<Partial<Record<FormErrorKey, string>>>({});
  const [seedKey, setSeedKey] = useState({ isOpen, isEdit, initialValues });
  const p = usePalette();

  const currencies: CurrencyCode[] = ['USD', 'CAD', 'INR'];
  // Suggestions only: any broker can be typed.
  const catalog = useCatalog(isOpen);
  const brokers = catalog.entries.filter((e) => e.group === 'brokers' && !e.name.includes(',')).map((e) => e.name);

  // BUG-02: seed form from initialValues when opening in edit mode.
  // Adjust during render (React docs) instead of setState-in-effect.
  if (
    isOpen !== seedKey.isOpen ||
    isEdit !== seedKey.isEdit ||
    initialValues !== seedKey.initialValues
  ) {
    setSeedKey({ isOpen, isEdit, initialValues });
    if (isOpen) {
      setFormData(formSeedFromProps(isOpen, isEdit, initialValues));
      setErrors({});
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<FormErrorKey, string>> = {};

    if (!formData.symbol.trim()) {
      newErrors.symbol = 'Symbol is required';
    } else if (formData.symbol.length > 10) {
      newErrors.symbol = 'Symbol must be 10 characters or less';
    }

    if (!formData.shares || parseFloat(formData.shares) <= 0) {
      newErrors.shares = 'Shares must be greater than 0';
    }

    if (!formData.averagePurchasePrice || parseFloat(formData.averagePurchasePrice) <= 0) {
      newErrors.averagePurchasePrice = 'Average purchase price must be greater than 0';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (validateForm()) {
      const shares = parseFloat(formData.shares);
      const averagePurchasePrice = parseFloat(formData.averagePurchasePrice);
      const holdingData: HoldingInput = {
        symbol: formData.symbol.toUpperCase().trim(),
        companyName: formData.companyName.trim() || undefined,
        shares,
        averagePurchasePrice,
        currency: formData.currency,
        broker: formData.broker.trim() || 'Manual',
        totalInvested: shares * averagePurchasePrice,
        notes: formData.notes || undefined,
      };

      onSubmit(holdingData);
    }
  };

  const handleInputChange = <K extends keyof FormDataState>(field: K, value: FormDataState[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (field === 'symbol' || field === 'shares' || field === 'averagePurchasePrice') {
      const errorKey: FormErrorKey = field;
      if (errors[errorKey]) {
        setErrors((prev) => ({ ...prev, [errorKey]: '' }));
      }
    }
  };

  const resetForm = () => {
    setFormData({ ...INITIAL_FORM });
    setErrors({});
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const inputClass = (hasError: boolean) =>
    `w-full px-3 py-2 bg-cp-canvas border rounded-cp text-cp-text placeholder:text-cp-muted focus:outline-none focus:border-cp-accent transition-colors ${
      hasError ? 'border-cp-loss' : 'border-cp-border hover:border-cp-border-strong'
    }`;

  const panelRef = useRef<HTMLDivElement>(null);

  // Modal: the page behind does not scroll, focus starts inside and returns on close.
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = panelRef.current?.querySelector<HTMLElement>('input:not([disabled]), select, textarea');
    (first ?? panelRef.current)?.focus();
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [isOpen]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      handleClose();
      return;
    }
    if (event.key !== 'Tab') return;
    // Keep Tab inside the dialog.
    const focusable = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
      ) ?? [],
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-neutral-900/50 animate-fade-in"
        onClick={onClose}
      />

      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-scale-in">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="holding-form-title"
          tabIndex={-1}
          onKeyDown={handleKeyDown}
          className="bg-cp-card rounded-cp-lg border border-cp-border max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain focus:outline-none"
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-cp-border">
            <h2 id="holding-form-title" className="text-xl font-medium text-cp-text tracking-tight">
              {isEdit ? 'Edit Holding' : 'Add New Holding'}
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={handleClose}
              className="-mr-2 inline-flex h-10 w-10 items-center justify-center rounded-cp text-cp-muted hover:text-cp-text transition-colors"
            >
              <AppIcon name="close" size={22} color={p.textSecondary} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-cp-muted mb-1">
                Symbol *
              </label>
              <input
                type="text"
                value={formData.symbol}
                onChange={(e) => handleInputChange('symbol', e.target.value)}
                className={inputClass(!!errors.symbol)}
                placeholder="AAPL"
                maxLength={10}
                disabled={isEdit}
              />
              {errors.symbol && (
                <div className="flex items-center mt-1 text-sm text-cp-loss">
                  <AppIcon name="alert" size={14} color={p.loss} className="mr-1" />
                  {errors.symbol}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-cp-muted mb-1">
                Company Name
              </label>
              <input
                type="text"
                value={formData.companyName}
                onChange={(e) => handleInputChange('companyName', e.target.value)}
                className={inputClass(false)}
                placeholder="Apple Inc."
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-cp-muted mb-1">
                  Shares *
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.shares}
                  onChange={(e) => handleInputChange('shares', e.target.value)}
                  className={`${inputClass(!!errors.shares)} tabular-nums`}
                  placeholder="100"
                  min="0.01"
                />
                {errors.shares && (
                  <div className="flex items-center mt-1 text-sm text-cp-loss">
                    <AppIcon name="alert" size={14} color={p.loss} className="mr-1" />
                    {errors.shares}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-cp-muted mb-1">
                  Avg Purchase Price *
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.averagePurchasePrice}
                  onChange={(e) => handleInputChange('averagePurchasePrice', e.target.value)}
                  className={`${inputClass(!!errors.averagePurchasePrice)} tabular-nums`}
                  placeholder="150.00"
                  min="0.01"
                />
                {errors.averagePurchasePrice && (
                  <div className="flex items-center mt-1 text-sm text-cp-loss">
                    <AppIcon name="alert" size={14} color={p.loss} className="mr-1" />
                    {errors.averagePurchasePrice}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-cp-muted mb-1">
                  Currency
                </label>
                <select
                  value={formData.currency}
                  onChange={(e) => handleInputChange('currency', e.target.value as CurrencyCode)}
                  className={inputClass(false)}
                >
                  {currencies.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-cp-muted mb-1">
                  Broker
                </label>
                <input
                  type="text"
                  list="holding-brokers"
                  aria-label="Broker"
                  maxLength={50}
                  value={formData.broker}
                  onChange={(e) => handleInputChange('broker', e.target.value)}
                  className={inputClass(false)}
                />
                <datalist id="holding-brokers">
                  {[...brokers, 'Manual'].map((broker) => (
                    <option key={broker} value={broker} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-cp-muted mb-1">
                Notes
              </label>
              <textarea
                value={formData.notes}
                onChange={(e) => handleInputChange('notes', e.target.value)}
                className={inputClass(false)}
                placeholder="Optional notes about this holding..."
                rows={3}
              />
            </div>

            <div className="flex gap-3 pt-4">
              <Button
                type="submit"
                disabled={isLoading}
                loading={isLoading}
                className="flex-1"
                icon={
                  !isLoading ? (
                    <AppIcon name={isEdit ? 'save' : 'plus'} size={16} color="currentColor" />
                  ) : undefined
                }
              >
                {isLoading
                  ? isEdit
                    ? 'Updating...'
                    : 'Adding...'
                  : isEdit
                    ? 'Update Holding'
                    : 'Add Holding'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleClose}
                disabled={isLoading}
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
};

export default HoldingForm;
