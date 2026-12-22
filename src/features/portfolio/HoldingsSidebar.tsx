import type { ReactNode } from 'react';
import { Logo } from '@/design/Logo';
import { dataColorVar, type DataSlot } from '@/design/dataColors';
import { costUnknownNote, percent, signedMoney, toneClass } from '@/features/portfolio/holdingsFormat';
import type { HoldingGroup } from '@/features/portfolio/holdingsModel';
import { COST_UNKNOWN, COST_UNKNOWN_HINT } from '@/features/portfolio/holdingsRowText';

const card = 'min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-4';
const heading = 'm-0 text-[15px] font-medium text-cp-text';

export interface MixItem {
  key: string;
  label: string;
  /** Value in the display currency; only its proportion is shown. */
  value: number;
  slot: DataSlot;
  icon?: ReactNode;
}

interface MixPanelProps {
  title: string;
  /** Largest first. Entries beyond the colour slots are expected to be folded by the caller. */
  items: readonly MixItem[];
  /** Key of the item the page is filtered to, if any. */
  selectedKey: string | null;
  onSelect: (item: MixItem) => void;
  hint: string;
}

/** Split of what is on screen as one stacked bar plus a legend that filters. */
export function MixPanel({ title, items, selectedKey, onSelect, hint }: MixPanelProps) {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  if (items.length === 0 || total <= 0) return null;
  const share = (item: MixItem) => (Math.max(0, item.value) / total) * 100;
  return (
    <section aria-label={title} className={card}>
      <h2 className={heading}>{title}</h2>
      <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-md" role="img" aria-label={items.map((item) => `${item.label} ${percent(share(item), 0)}`).join(', ')}>
        {items.map((item) => (
          <span
            key={item.key}
            data-chart-mark
            className="block h-full min-w-[2px]"
            style={{ width: `${share(item)}%`, background: dataColorVar(item.slot) }}
          />
        ))}
      </div>
      <ul className="m-0 mt-2 list-none p-0">
        {items.map((item) => {
          const selected = selectedKey === item.key;
          return (
            <li key={item.key}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(item)}
                className={`flex min-h-10 w-full items-center justify-between gap-3 rounded-lg bg-transparent px-1.5 text-left text-[13px] hover:bg-cp-canvas ${
                  selected ? 'bg-cp-accent-soft' : ''
                }`}
              >
                <span className="flex min-w-0 items-center gap-2 text-cp-text">
                  {item.icon ?? (
                    <i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: dataColorVar(item.slot) }} />
                  )}
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="shrink-0 font-medium tabular-nums text-cp-text">{percent(share(item), 0)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="m-0 mt-1 text-xs text-cp-muted">{hint}</p>
    </section>
  );
}

interface GainByAccountProps {
  /** Account groups of the rows on screen. */
  groups: readonly HoldingGroup[];
  currency: string;
  logoFor: (institution: string | null | undefined) => string | undefined;
}

/** Gain or loss of each account, as bars on one scale. Follows the filters. */
export function GainByAccount({ groups, currency, logoFor }: GainByAccountProps) {
  if (groups.length === 0) return null;
  // An account where no cost is known has no gain: it is listed last, with no bar.
  const known = (group: HoldingGroup) => group.costUnknown < group.count;
  const sorted = [...groups].sort(
    (a, b) => Number(known(b)) - Number(known(a)) || b.gainBase - a.gainBase || a.label.localeCompare(b.label),
  );
  const peak = Math.max(...sorted.filter(known).map((group) => Math.abs(group.gainBase)), 0);
  const leftOut = groups.reduce((sum, group) => sum + group.costUnknown, 0);
  return (
    <section aria-label="Gain by account" className={card}>
      <h2 className={heading}>Gain by account</h2>
      <ul className="m-0 mt-3 flex list-none flex-col gap-3 p-0">
        {sorted.map((group) => (
          <li key={group.key} className="min-w-0">
            <div className="flex items-center justify-between gap-3 text-[13px]">
              <span className="flex min-w-0 items-center gap-2 text-cp-text">
                <Logo src={logoFor(group.institution)} name={group.institution ?? group.label} size="xs" />
                <span className="truncate">{group.label}</span>
              </span>
              {known(group) ? (
                <span className={`shrink-0 font-medium tabular-nums ${toneClass(group.gainBase)}`}>
                  {signedMoney(group.gainBase, currency)}
                </span>
              ) : (
                <span className="shrink-0 text-xs text-cp-muted" title={COST_UNKNOWN_HINT}>
                  {COST_UNKNOWN}
                </span>
              )}
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-cp-border" aria-hidden="true">
              {known(group) && (
                <div
                  className={`h-full rounded-full ${group.gainBase < 0 ? 'bg-cp-loss' : 'bg-cp-gain'}`}
                  style={{ width: `${peak > 0 ? (Math.abs(group.gainBase) / peak) * 100 : 0}%` }}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
      {leftOut > 0 && (
        <p className="m-0 mt-3 text-xs text-cp-muted" data-testid="gain-left-out">
          {costUnknownNote(leftOut)}.
        </p>
      )}
    </section>
  );
}
