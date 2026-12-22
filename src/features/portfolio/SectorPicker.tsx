import { useState, type ChangeEvent } from 'react';
import { STANDARD_SECTORS } from '@/features/portfolio/standardSectors';

const CLEAR = '__clear__';

interface SectorPickerProps {
  symbol: string;
  /** The sector the user picked earlier, if any. */
  choice: string | null;
  /** Saves the pick (null clears it). */
  onChange: (symbol: string, sector: string | null) => Promise<void>;
}

/**
 * Lets the user set the sector of a holding no sector list covers (small
 * companies), or change a sector they set before. A sector from an exchange
 * list always wins, so this is only shown when there is none.
 */
export function SectorPicker({ symbol, choice, onChange }: SectorPickerProps) {
  const [saving, setSaving] = useState(false);

  const handleChange = async (e: ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    if (!value) return;
    setSaving(true);
    try {
      await onChange(symbol, value === CLEAR ? null : value);
    } finally {
      setSaving(false);
    }
  };

  return (
    <select
      aria-label={choice ? `Sector of ${symbol} (set by you)` : `Set sector for ${symbol}`}
      title={choice ? 'Sector set by you. Change it here.' : 'No sector data for this stock. Set one.'}
      value={choice ?? ''}
      disabled={saving}
      onChange={handleChange}
      onClick={(e) => e.stopPropagation()}
      className={`max-w-[11rem] shrink-0 cursor-pointer truncate rounded-md border px-1.5 py-px text-[11px] font-medium leading-4 ${
        choice ? 'border-cp-border text-cp-muted' : 'border-dashed border-cp-border text-cp-muted'
      } bg-transparent disabled:opacity-60`}
    >
      {!choice && <option value="">Set sector</option>}
      {STANDARD_SECTORS.map((sector) => (
        <option key={sector} value={sector}>
          {sector}
        </option>
      ))}
      {choice && <option value={CLEAR}>Clear (Unclassified)</option>}
    </select>
  );
}
