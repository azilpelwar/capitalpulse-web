import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { Logo } from '@/design/Logo';
import { Segmented } from '@/design/Segmented';
import { CategoryPicker } from '@/features/spending/CategoryPicker';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import type { CustomCategory } from '@/features/spending/contract';
import { countChoices, hasCategory, signedAmount, whyItCounts } from '@/features/spending/countsAs';
import { displayMerchant, formatMoney } from '@/features/spending/format';
import { TransactionIcon } from '@/features/spending/TransactionIcon';
import { formatDayHeading } from '@/features/spending/spendingView';
import type { CountsAsRequest, SpendingTransactionItem } from '@/features/spending/transactionContract';

export interface TransactionActions {
  onCount: (request: CountsAsRequest) => Promise<void>;
  onCategory: (tx: SpendingTransactionItem, category: string, applyTo: 'one' | 'all') => Promise<void>;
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
  visuals: CategoryVisuals;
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
export function TransactionDetails({ tx, customCategories, visuals, institutionLogo, actions, onClose }: TransactionDetailsProps) {
  const [scope, setScope] = useState<'one' | 'all'>(tx.namesPayee ? 'all' : 'one');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const name = displayMerchant(tx.merchant) || 'No description';
  // The keyboard goes where the eye goes: on a wide screen the details are far from the row in the page's order.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  /** True when it worked. '' as the message: show the one the rejection carries. */
  const save = async (work: () => Promise<void>, message = "Couldn't save that, so nothing was changed. Try again.") => {
    setSaving(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (reason) {
      setError(message || (reason instanceof Error ? reason.message : ''));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const createCategory = (label: string) =>
    save(async () => {
      const created = await actions.onCreateCategory(label);
      await actions.onCategory(tx, created.key, scope).catch(() => {
        throw new Error(`Added ${created.label}, but couldn't use it here. Pick it from the list.`);
      });
    }, '');

  return (
    <section aria-label={`Details of ${name}`} data-testid="transaction-details" className="min-w-0">
      <div className="flex items-start gap-3">
        <TransactionIcon tx={tx} visuals={visuals} />
        <h3 ref={heading} tabIndex={-1} className="m-0 min-w-0 flex-1 pt-1 break-words text-base font-medium tracking-tight text-cp-text focus:outline-none">
          {name}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="-mr-2 -mt-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-cp text-cp-muted hover:text-cp-text"
        >
          <AppIcon name="close" size={16} color="currentColor" />
        </button>
      </div>
      <p className="m-0 mt-2 text-2xl font-medium tracking-tight text-cp-text tabular-nums">{signedAmount(tx)}</p>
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
        ) : null}
      </Part>

      {hasCategory(tx) ? (
        <Part title="Category">
          <label htmlFor={`${id}-category`} className="sr-only">
            Category for {name}
          </label>
          <CategoryPicker
            id={`${id}-category`}
            value={tx.category}
            custom={customCategories}
            disabled={saving}
            onPick={(key) => void save(() => actions.onCategory(tx, key, scope))}
            onCreate={createCategory}
          />
        </Part>
      ) : null}

      {tx.pairedWith ? null : tx.namesPayee ? (
        <Part title="A change covers">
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
          <p className="m-0 mt-1.5 text-[13px] text-cp-muted">
            {scope === 'all' ? `Everything from ${name}, past and future.` : 'Only this transaction. The others stay as they are.'}
          </p>
        </Part>
      ) : (
        <p className="m-0 mt-3 text-[13px] text-cp-muted">A change covers this one only, because the bank&apos;s text names nobody.</p>
      )}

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
