import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/design/Select';
import { CategoryPicker } from '@/features/spending/CategoryPicker';
import type { CustomCategory, TreatAs } from '@/features/spending/contract';
import { countChoices } from '@/features/spending/countsAs';
import type { BulkRequest, SpendingTransactionItem } from '@/features/spending/transactionContract';

interface BulkBarProps {
  picked: readonly SpendingTransactionItem[];
  custom: readonly CustomCategory[];
  onApply: (picked: readonly SpendingTransactionItem[], change: Omit<BulkRequest, 'ids'>) => Promise<void>;
  /** Rejects with a message meant for the user. */
  onCreateCategory: (label: string) => Promise<CustomCategory>;
  onClear: () => void;
}

/** What every picked transaction can be: a refund only when all of them came in. */
function choicesFor(picked: readonly SpendingTransactionItem[]): { treatAs: TreatAs; label: string }[] {
  const directions = new Set(picked.map((tx) => tx.direction));
  if (directions.size === 1) return [...countChoices(picked[0]?.direction ?? 'out')];
  return countChoices('out').map((c) => (c.treatAs === 'count' ? { ...c, label: 'Spending or income' } : c));
}

/** One category, or one way to count, for everything picked. */
export function BulkBar({ picked, custom, onApply, onCreateCategory, onClear }: BulkBarProps) {
  const [category, setCategory] = useState('');
  const [treatAs, setTreatAs] = useState<TreatAs | ''>('');
  const [names, setNames] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choices = choicesFor(picked);
  // Picking more can take a choice away.
  const counted = choices.some((c) => c.treatAs === treatAs) ? treatAs : '';
  const count = picked.length;

  const apply = async () => {
    setSaving(true);
    setError(null);
    try {
      await onApply(picked, {
        ...(category ? { category } : {}),
        ...(counted ? { treatAs: counted } : {}),
        applyTo: names ? 'all' : 'one',
      });
    } catch {
      setError("Couldn't save that, so nothing was changed. Try again.");
      setSaving(false);
    }
  };

  const create = async (label: string) => {
    setError(null);
    try {
      setCategory((await onCreateCategory(label)).key);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : null);
      return false;
    }
  };

  return (
    <section
      aria-label="Change the picked transactions"
      data-testid="bulk-bar"
      className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 rounded-cp-md border border-cp-accent bg-cp-card p-3 shadow-lg sm:p-4 md:bottom-4"
    >
      <div className="grid min-w-0 grid-cols-2 items-start gap-2 sm:gap-3 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <p className="col-span-2 m-0 flex min-h-10 items-center justify-between gap-3 text-sm font-medium text-cp-text lg:col-span-1" aria-live="polite">
          {count.toLocaleString()} picked
          <button type="button" onClick={onClear} className="min-h-10 text-[13px] font-medium text-cp-accent hover:underline">
            Clear
          </button>
        </p>
        <div className="min-w-0">
          <CategoryPicker
            label="Set category"
            value={category}
            placeholder="Set category…"
            custom={custom}
            disabled={saving}
            onPick={setCategory}
            onCreate={create}
            createLabel="Add"
          />
        </div>
        <Select
          aria-label="Count as"
          value={counted}
          disabled={saving}
          wrapperClassName="w-full"
          className="w-full md:h-10"
          onChange={(event) => setTreatAs(event.target.value as TreatAs | '')}
        >
          <option value="">Count as…</option>
          {choices.map((c) => (
            <option key={c.treatAs} value={c.treatAs}>
              {c.label}
            </option>
          ))}
        </Select>
        <Button type="button" size="sm" className="col-span-2 min-h-10 lg:col-span-1" loading={saving} disabled={!category && !counted} onClick={() => void apply()}>
          Apply to {count.toLocaleString()}
        </Button>
      </div>
      <label className="mt-1 flex min-h-10 items-center gap-2 text-[13px] text-cp-text">
        <input type="checkbox" checked={names} disabled={saving} onChange={(event) => setNames(event.target.checked)} />
        Also all others from the same names, past and future
      </label>
      {error ? (
        <p role="alert" className="m-0 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
    </section>
  );
}
