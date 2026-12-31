import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { Logo } from '@/design/Logo';
import { Segmented } from '@/design/Segmented';
import { Select } from '@/design/Select';
import { CATEGORY_META, NEW_CATEGORY_VALUE, SPENDING_CATEGORIES } from '@/features/spending/categories';
import type { CustomCategory } from '@/features/spending/contract';
import { countChoices, hasCategory, signedAmount, whyItCounts } from '@/features/spending/countsAs';
import { displayMerchant, formatMoney } from '@/features/spending/format';
import { formatDayHeading } from '@/features/spending/spendingView';
import type { CountsAsRequest, SpendingTransactionItem } from '@/features/spending/transactionContract';

export interface TransactionActions {
  onCount: (request: CountsAsRequest) => Promise<void>;
  onCategory: (merchant: string, category: string) => Promise<void>;
  /** Rejects with a message meant for the user. */
  onCreateCategory: (label: string) => Promise<CustomCategory>;
  /** Undo a match: both halves count on their own again. */
  onSeparate: (id: string, otherId: string) => Promise<void>;
  /** Remove a row a bank email was wrongly read as. */
  onNotTransaction: (id: string) => Promise<void>;
}

interface TransactionDetailsProps {
  tx: SpendingTransactionItem;
  customCategories: readonly CustomCategory[];
  institutionLogo: (label: string) => string | null | undefined;
  actions: TransactionActions;
  onClose: () => void;
}

const LINK = 'inline-flex min-h-10 items-center text-[13px] font-medium text-cp-accent hover:underline disabled:opacity-50';

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-4 border-t border-cp-border pt-3">
      <h4 className="m-0 mb-1.5 text-[13px] font-medium text-cp-text">{title}</h4>
      {children}
    </div>
  );
}

/** Everything about one transaction: how it counts and why, its category, and the bank's own text. */
export function TransactionDetails({ tx, customCategories, institutionLogo, actions, onClose }: TransactionDetailsProps) {
  const [scope, setScope] = useState<'one' | 'all'>(tx.namesPayee ? 'all' : 'one');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const id = useId();
  const name = displayMerchant(tx.merchant) || 'No description';

  const save = async (work: () => Promise<void>, message = "Couldn't save that. Try again.") => {
    setSaving(true);
    setError(null);
    try {
      await work();
    } catch (reason) {
      setError(message || (reason instanceof Error ? reason.message : ''));
    } finally {
      setSaving(false);
    }
  };

  const addCategory = (event: FormEvent) => {
    event.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    // '' : show the message the rejection carries.
    void save(async () => {
      const created = await actions.onCreateCategory(label);
      setNaming(false);
      setNewLabel('');
      await actions.onCategory(tx.merchant, created.key).catch(() => {
        throw new Error(`Added ${created.label}, but couldn't use it here. Pick it from the list.`);
      });
    }, '');
  };

  return (
    <section aria-label={`Details of ${name}`} data-testid="transaction-details" className="min-w-0">
      <div className="flex items-start justify-between gap-2">
        <h3 className="m-0 min-w-0 break-words text-base font-medium tracking-tight text-cp-text">{name}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="-mr-2 -mt-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-cp text-cp-muted hover:text-cp-text"
        >
          <AppIcon name="close" size={16} color="currentColor" />
        </button>
      </div>
      <p className="m-0 text-2xl font-medium tracking-tight text-cp-text tabular-nums">{signedAmount(tx)}</p>
      {tx.original ? (
        <p className="m-0 text-[13px] text-cp-muted">
          {formatMoney(tx.original.amount, tx.original.currency)}, converted at that day&apos;s rate
        </p>
      ) : null}
      <p className="m-0 mt-1 break-words text-[13px] text-cp-muted">
        {formatDayHeading(tx.date)} · <Logo src={institutionLogo(tx.cardLabel)} name={tx.cardLabel} size="xs" className="mr-1 align-middle" />
        {tx.cardLabel}
        {tx.pending ? ' · Pending' : ''}
      </p>

      {error ? (
        <p role="alert" className="m-0 mt-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}

      <Part title="Counts as">
        {tx.pairedWith ? null : (
          <div role="group" aria-label="Counts as" className="flex flex-wrap gap-1.5">
            {countChoices(tx.direction).map((choice) => {
              const on = tx.countsAs === choice.countsAs;
              return (
                <button
                  key={choice.countsAs}
                  type="button"
                  aria-pressed={on}
                  disabled={saving}
                  onClick={() => void save(() => actions.onCount({ transactionId: tx.id, treatAs: choice.treatAs, applyTo: scope }))}
                  className={`min-h-10 rounded-cp border px-3 text-[13px] font-medium transition-colors disabled:opacity-50 ${
                    on ? 'border-cp-accent bg-cp-accent-soft text-cp-accent' : 'border-cp-border text-cp-text hover:border-cp-border-strong'
                  }`}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>
        )}
        <p className="m-0 mt-2 text-[13px] text-cp-muted" data-testid="why-it-counts">
          {whyItCounts(tx)}
        </p>
        {tx.pairedWith ? (
          <button type="button" disabled={saving} className={LINK} onClick={() => void save(() => actions.onSeparate(tx.id, tx.pairedWith?.id ?? ''))}>
            These don&apos;t belong together
          </button>
        ) : tx.namesPayee ? (
          <div className="mt-2">
            <p className="m-0 mb-1 text-[13px] text-cp-muted">A change covers</p>
            <Segmented
              ariaLabel="A change covers"
              size="sm"
              value={scope}
              onChange={setScope}
              options={[
                { value: 'all', label: 'All from this name' },
                { value: 'one', label: 'Just this one' },
              ]}
              className="[&>button]:min-h-10"
            />
          </div>
        ) : (
          <p className="m-0 mt-1 text-[13px] text-cp-muted">A change covers this one only, because the bank&apos;s text names nobody.</p>
        )}
      </Part>

      {hasCategory(tx) ? (
        <Part title="Category">
          <label htmlFor={`${id}-category`} className="sr-only">
            Category for {name}
          </label>
          <Select
            id={`${id}-category`}
            value={tx.category}
            disabled={saving}
            wrapperClassName="w-full"
            className="w-full"
            onChange={(event) => {
              const next = event.target.value;
              if (next === NEW_CATEGORY_VALUE) setNaming(true);
              else void save(() => actions.onCategory(tx.merchant, next));
            }}
          >
            {SPENDING_CATEGORIES.map((key) => (
              <option key={key} value={key}>
                {CATEGORY_META[key].label}
              </option>
            ))}
            {customCategories.length > 0 ? (
              <optgroup label="Your categories">
                {customCategories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            <option value={NEW_CATEGORY_VALUE}>+ New category…</option>
          </Select>
          {naming ? (
            <form onSubmit={addCategory} className="mt-2 flex flex-wrap items-center gap-2">
              <input
                aria-label="New category name"
                autoFocus
                maxLength={40}
                value={newLabel}
                onChange={(event) => setNewLabel(event.target.value)}
                className="h-10 min-w-0 flex-1 rounded-cp border border-cp-border bg-cp-canvas px-3 text-sm text-cp-text focus:border-cp-accent focus:outline-none"
              />
              <button type="submit" disabled={saving || !newLabel.trim()} className={LINK}>
                Add and use
              </button>
              <button type="button" onClick={() => setNaming(false)} className={LINK}>
                Cancel
              </button>
            </form>
          ) : null}
          <p className="m-0 mt-1.5 text-[13px] text-cp-muted">Applies to every purchase from {name}, now and later.</p>
        </Part>
      ) : null}

      <Part title="Bank's own text">
        <p className="m-0 break-words text-[13px] text-cp-text [overflow-wrap:anywhere]">{tx.description || 'None'}</p>
        {tx.source === 'gmail' ? (
          <button type="button" disabled={saving} className={LINK} onClick={() => void save(() => actions.onNotTransaction(tx.id))}>
            Read from a bank email by mistake? Remove it
          </button>
        ) : null}
      </Part>
    </section>
  );
}
