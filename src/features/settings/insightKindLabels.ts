/**
 * Human names for insight rule kinds (the keys in "muted insights").
 * Known kinds get a friendly name; anything else is read from the key itself,
 * so a rule added later shows sensibly with no change here.
 */
const KNOWN_KINDS: Record<string, { label: string; hint: string }> = {
  price_increase: { label: 'Price increases', hint: 'A subscription or bill that went up' },
  bill_above_usual: { label: 'Bills higher than usual', hint: 'A regular bill that came in above its usual amount' },
  duplicate_charge: { label: 'Possible duplicate charges', hint: 'The same amount charged twice close together' },
  renewal_due: { label: 'Upcoming renewals', hint: 'A yearly or monthly charge that is due soon' },
  fx_fee: { label: 'Foreign transaction fees', hint: 'Fees paid on purchases in another currency' },
  category_high: { label: 'Category above average', hint: 'A category running above your usual spend' },
  new_recurring: { label: 'New recurring charges', hint: 'A charge that started repeating' },
  charged_after_cancel_plan: {
    label: 'Charges after a planned cancellation',
    hint: 'Something you planned to cancel charged again',
  },
  concentration: { label: 'Concentration', hint: 'A few holdings making up a large share of the total' },
  drawdown: { label: 'Drops from a recent high', hint: 'Your investments falling from their recent peak' },
};

const ACRONYMS = new Set(['fx', 'etf', 'ai', 'usd', 'cad', 'inr', 'tfsa', 'rrsp', 'fhsa', 'gst', 'hst', 'atm', 'id']);

/** "price_increase" -> "Price increase", "fx_fee" -> "FX fee". */
export function humanizeInsightKind(kind: string): string {
  const words = kind
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase());
  if (words.length === 0) return 'Other insights';
  return words
    .map((word, index) => {
      if (ACRONYMS.has(word)) return word.toUpperCase();
      return index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word;
    })
    .join(' ');
}

export function insightKindLabel(kind: string): string {
  return KNOWN_KINDS[kind]?.label ?? humanizeInsightKind(kind);
}

/** One line on what the kind covers; null for kinds this version does not know. */
export function insightKindHint(kind: string): string | null {
  return KNOWN_KINDS[kind]?.hint ?? null;
}
