/**
 * Shared pieces of the AI-written insights: helpers to build a fact pack, the
 * text of an AI insight with its values printed by the app, and the merge of
 * AI insights with the rule insights of a page.
 *
 * Nothing here knows a page or a rule kind.
 */
import type { Insight } from '@/design/insights';
import { formatCurrency } from '@/utils/formatters';
import type { FactItem, FactValue, SmartInsight, SmartValue } from '@/services/smartInsights';

const round = (value: number, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Value builders. Each returns null for a missing number so callers can list them freely. */
export const fact = {
  money: (label: string, value: number | null | undefined, currency: string): FactValue | null =>
    finite(value) ? { label, type: 'money', value: round(value), currency } : null,
  percent: (label: string, value: number | null | undefined): FactValue | null =>
    finite(value) ? { label, type: 'percent', value: round(value, 1) } : null,
  count: (label: string, value: number | null | undefined): FactValue | null =>
    finite(value) ? { label, type: 'count', value: Math.round(value) } : null,
  date: (label: string, value: string | null | undefined): FactValue | null =>
    typeof value === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(value) ? { label, type: 'date', value } : null,
  text: (label: string, value: string | null | undefined): FactValue | null =>
    typeof value === 'string' && value.trim() ? { label, type: 'text', value: value.trim().slice(0, 120) } : null,
};

const humanize = (key: string) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();

const SKIP_KEY = /^(id|kind)$|ids?$|key$|url$/i;
const PERCENT_KEY = /percent|share/i;
const COUNT_KEY = /count|days|charges|times|holdings$|lots$|months$/i;
const DATE_VALUE = /^\d{4}-\d{2}(-\d{2})?$/;

/**
 * Typed values from a rule's fact object, by the shape and name of each field.
 * This is what lets a rule added later reach the model with no change here:
 * numbers are money unless the name says percent or count, date-shaped strings
 * are dates, other strings (and lists of strings) are names.
 */
export function valuesFromFact(facts: Record<string, unknown>, currency: string, max = 12): (FactValue | null)[] {
  const out: (FactValue | null)[] = [];
  for (const [key, raw] of Object.entries(facts)) {
    if (out.length >= max) break;
    if (SKIP_KEY.test(key) || raw === null || raw === undefined) continue;
    const label = humanize(key);
    if (typeof raw === 'number') {
      if (PERCENT_KEY.test(key)) out.push(fact.percent(label, raw));
      else if (COUNT_KEY.test(key)) out.push(fact.count(label, raw));
      else out.push(fact.money(label, raw, currency));
    } else if (typeof raw === 'string') {
      if (/currency/i.test(key)) out.push(fact.text(label, raw));
      else out.push(DATE_VALUE.test(raw) ? fact.date(label, raw) : fact.text(label, raw));
    } else if (typeof raw === 'boolean') {
      if (raw) out.push(fact.text(label, 'yes'));
    } else if (Array.isArray(raw)) {
      const texts = raw.filter((entry): entry is string => typeof entry === 'string');
      if (texts.length === 0) continue;
      if (texts.every((entry) => DATE_VALUE.test(entry))) {
        for (const entry of [...new Set(texts)].slice(0, 3)) out.push(fact.date(label, entry));
      } else {
        out.push(fact.text(label, texts.slice(0, 6).join(', ')));
      }
    }
  }
  return out;
}

/** "price_increase" -> "price increase": the note of a rule's item. */
export function kindNote(kind: string): string {
  return humanize(kind) || 'something to look at';
}

/** Make any text safe for an item id (letters, digits and `_ - .`). */
export function factIdPart(value: string | number): string {
  return String(value).trim().replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 60) || '_';
}

export function factItem(
  id: string,
  kind: string,
  note: string,
  values: (FactValue | null)[],
  flagged = false,
): FactItem {
  return { id: id.slice(0, 160), kind, note, flagged, values: values.filter((value): value is FactValue => value !== null) };
}

const WHOLE_FROM = 100;

/** One value as the app prints it. Money goes through `formatCurrency`, so "hide amounts" masks it. */
export function formatSmartValue(value: SmartValue, fallbackCurrency: string): string {
  const raw = value.value;
  switch (value.type) {
    case 'money': {
      const amount = Number(raw) || 0;
      const currency = value.currency ?? fallbackCurrency;
      return Math.abs(amount) < WHOLE_FROM
        ? formatCurrency(amount, currency)
        : formatCurrency(Math.round(amount), currency).replace(/\.00(?!\d)/, '');
    }
    case 'percent': {
      const percent = Number(raw) || 0;
      return `${Math.abs(percent) >= 10 || Number.isInteger(percent) ? Math.round(percent) : percent.toFixed(1)}%`;
    }
    case 'count':
      return Math.round(Number(raw) || 0).toLocaleString();
    case 'number':
      return (Number(raw) || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
    case 'date': {
      const text = String(raw);
      const day = /^\d{4}-\d{2}-\d{2}$/.test(text);
      const date = new Date(day ? `${text}T00:00:00Z` : `${text}-01T00:00:00Z`);
      if (Number.isNaN(date.getTime())) return text;
      return new Intl.DateTimeFormat(undefined, day
        ? { month: 'short', day: 'numeric', timeZone: 'UTC' }
        : { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
    }
    default:
      return String(raw);
  }
}

const REF = /\{(v\d{1,4})\}/g;

/**
 * The model's text with every `{v3}` replaced by its value. Null when a mark
 * has no value (the insight is then not shown: the rule version stays).
 */
export function renderSmartText(text: string, values: Record<string, SmartValue>, currency: string): string | null {
  let missing = false;
  const out = text.replace(REF, (_match, ref: string) => {
    const value = values[ref];
    if (!value) {
      missing = true;
      return '';
    }
    return formatSmartValue(value, currency);
  });
  return missing || /[{}]/.test(out) ? null : out;
}

/**
 * AI insights first, then the rule insights they do not cover.
 *
 * An AI insight takes the id, kind, icon and action of the rule insight it is
 * mainly about, so "Dismiss" and "Don't show this kind again" act on the same
 * thing whichever wording is on screen, and its button still goes to the
 * right place. One that is only about background facts gets an "Ask AI" link.
 *
 * Call while rendering: amounts follow "hide amounts".
 */
export function mergeSmartInsights(
  rules: readonly Insight[],
  smart: readonly SmartInsight[],
  currency: string,
): Insight[] {
  if (smart.length === 0) return [...rules];
  const ruleById = new Map(rules.map((insight) => [insight.id, insight]));
  const covered = new Set<string>();
  const taken = new Set<string>();
  const out: Insight[] = [];
  for (const insight of smart) {
    const title = renderSmartText(insight.title, insight.values, currency);
    const body = renderSmartText(insight.body, insight.values, currency);
    const step = insight.step ? renderSmartText(insight.step, insight.values, currency) : null;
    if (title === null || body === null) continue;
    // The rule this is mainly about: its own main item, or the first rule it draws on.
    const rule = ruleById.get(insight.itemId) ?? insight.itemIds.map((id) => ruleById.get(id)).find((r) => r !== undefined);
    const id = rule?.id ?? insight.itemId;
    if (taken.has(id)) continue;
    taken.add(id);
    for (const itemId of insight.itemIds) covered.add(itemId);
    out.push({
      id,
      kind: rule?.kind ?? insight.kind,
      title,
      sentence: step ? `${body} ${step}` : body,
      icon: rule?.icon ?? 'spark',
      action: rule?.action,
      askAi: rule?.askAi ?? `Tell me more about this: ${title}`,
      ai: true,
    });
  }
  return [...out, ...rules.filter((insight) => !covered.has(insight.id) && !taken.has(insight.id))];
}
