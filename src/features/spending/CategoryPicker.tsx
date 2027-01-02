import { useState, type FormEvent } from 'react';
import { Select } from '@/design/Select';
import { CATEGORY_META, NEW_CATEGORY_VALUE, SPENDING_CATEGORIES } from '@/features/spending/categories';
import type { CustomCategory } from '@/features/spending/contract';

interface CategoryPickerProps {
  id?: string;
  label?: string;
  value: string;
  /** Shown first while nothing is chosen. */
  placeholder?: string;
  custom: readonly CustomCategory[];
  disabled?: boolean;
  onPick: (key: string) => void;
  /** Adds the category and uses it. Resolves true when that worked. */
  onCreate: (label: string) => Promise<boolean>;
  createLabel?: string;
}

const LINK = 'inline-flex min-h-10 items-center text-[13px] font-medium text-cp-accent hover:underline disabled:opacity-50';

/** Every category, the user's own, and a way to add one without leaving the place. */
export function CategoryPicker({ id, label, value, placeholder, custom, disabled = false, onPick, onCreate, createLabel = 'Add and use' }: CategoryPickerProps) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !(await onCreate(name.trim()))) return;
    setNaming(false);
    setName('');
  };

  return (
    <>
      <Select
        id={id}
        aria-label={label}
        value={value}
        disabled={disabled}
        wrapperClassName="w-full"
        className="w-full md:h-10"
        onChange={(event) => {
          if (event.target.value === NEW_CATEGORY_VALUE) setNaming(true);
          else onPick(event.target.value);
        }}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {SPENDING_CATEGORIES.map((key) => (
          <option key={key} value={key}>
            {CATEGORY_META[key].label}
          </option>
        ))}
        {custom.length > 0 ? (
          <optgroup label="Your categories">
            {custom.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </optgroup>
        ) : null}
        <option value={NEW_CATEGORY_VALUE}>+ New category…</option>
      </Select>
      {naming ? (
        <form onSubmit={(event) => void add(event)} className="mt-2 flex flex-wrap items-center gap-2">
          <input
            aria-label="New category name"
            autoFocus
            maxLength={40}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-10 min-w-0 flex-1 rounded-cp border border-cp-border bg-cp-canvas px-3 text-sm text-cp-text focus:border-cp-accent focus:outline-none"
          />
          <button type="submit" disabled={disabled || !name.trim()} className={LINK}>
            {createLabel}
          </button>
          <button type="button" onClick={() => setNaming(false)} className={LINK}>
            Cancel
          </button>
        </form>
      ) : null}
    </>
  );
}
