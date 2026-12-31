/**
 * Insight sentences for the backend's spending flags. No model is involved:
 * each rule kind has a template filled from the flag's facts, and every
 * amount goes through `formatMoney`, so "hide amounts" masks the sentences.
 *
 * A kind this build does not know (added to the backend later) gets the
 * generic template instead of being dropped or crashing.
 */
import type { Insight } from '@/design/insights';
import type { AppIconName } from '@/design/Icons';
import { formatMoney, formatShortDate } from '@/features/spending/format';
import type { InsightFlag, RecurringResponse, RecurringSeries } from '@/features/spending/periodContract';

/** What an insight's action asks the page to do. */
export interface FlagActions {
  /** Open the review of a recurring series and scroll to it. */
  showSeries: (seriesId: string) => void;
  /** Filter the purchase list to these charges (and widen the range if they are outside it). */
  showTransactions: (ids: string[], label: string, date: string) => void;
  showMerchant: (merchantKey: string, label: string) => void;
  showCategory: (category: string, range: { from: string; to: string } | null) => void;
}

export interface FlagContext {
  actions: FlagActions;
  seriesById: ReadonlyMap<string, RecurringSeries>;
  categoryLabel: (category: string | null | undefined) => string;
}

type Facts = Record<string, unknown>;

const num = (facts: Facts, key: string): number | null => {
  const value = facts[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};
const str = (facts: Facts, key: string): string | null => {
  const value = facts[key];
  return typeof value === 'string' && value !== '' ? value : null;
};
const strList = (facts: Facts, key: string): string[] => {
  const value = facts[key];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
};

const CADENCE_ADVERB: Record<string, string> = {
  weekly: 'a week',
  biweekly: 'every 2 weeks',
  monthly: 'a month',
  quarterly: 'a quarter',
  yearly: 'a year',
};
const CADENCE_LABEL: Record<string, string> = {
  weekly: 'Weekly',
  biweekly: 'Every 2 weeks',
  monthly: 'Monthly',
  quarterly: 'Every 3 months',
  yearly: 'Yearly',
};

/** "price_increase" -> "Price increase". */
export function humanizeKind(kind: string): string {
  const words = kind.replace(/[_-]+/g, ' ').trim();
  if (!words) return 'Something to look at';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function cadenceLabel(cadence: string): string {
  return CADENCE_LABEL[cadence] ?? humanizeKind(cadence);
}

function perCadence(cadence: string | null): string {
  if (!cadence) return '';
  return CADENCE_ADVERB[cadence] ? ` ${CADENCE_ADVERB[cadence]}` : ` (${humanizeKind(cadence).toLowerCase()})`;
}

export function daysAway(days: number): string {
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

function monthYear(month: string): string {
  if (!/^\d{4}-\d{2}$/.test(month)) return month;
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}

function percent(value: number): string {
  return `${Math.round(value)}%`;
}

interface Template {
  title: string;
  sentence: string;
  icon: AppIconName;
  /** Label of the action; where it goes is decided by `defaultAction` unless `action` is set. */
  actionLabel?: string;
  action?: Insight['action'];
  askAi: string;
}

/** Scroll to the series when it is on the page, otherwise filter purchases to the merchant. */
function defaultAction(flag: InsightFlag, context: FlagContext, label: string): Insight['action'] {
  const { actions, seriesById } = context;
  if (flag.seriesId && seriesById.has(flag.seriesId)) {
    const id = flag.seriesId;
    return { label, onClick: () => actions.showSeries(id) };
  }
  if (flag.merchantKey) {
    const key = flag.merchantKey;
    const name = flag.merchant ?? flag.merchantKey;
    return { label: `See ${name} purchases`, onClick: () => actions.showMerchant(key, name) };
  }
  return undefined;
}

function generic(flag: InsightFlag, context: FlagContext): Template {
  const merchant = flag.merchant;
  const amount = num(flag.facts ?? {}, 'amount');
  const parts = [`We noticed this on ${formatShortDate(flag.date)}`];
  if (flag.category) parts.push(` in ${context.categoryLabel(flag.category)}`);
  parts.push('.');
  if (amount !== null) parts.push(` Amount: ${formatMoney(amount, flag.currency)}.`);
  return {
    title: merchant ? `${humanizeKind(flag.kind)}: ${merchant}` : humanizeKind(flag.kind),
    sentence: parts.join(''),
    icon: 'spark',
    actionLabel: 'Take a look',
    askAi: merchant
      ? `What should I know about the "${humanizeKind(flag.kind).toLowerCase()}" note on ${merchant}?`
      : `What does the "${humanizeKind(flag.kind).toLowerCase()}" note on my spending mean?`,
  };
}

function template(flag: InsightFlag, context: FlagContext): Template {
  const f = flag.facts ?? {};
  const money = (value: number, whole = false) => formatMoney(value, flag.currency, { whole });
  const merchant = flag.merchant ?? 'A merchant';
  const { actions } = context;

  switch (flag.kind) {
    case 'price_increase': {
      const oldAmount = num(f, 'oldAmount');
      const newAmount = num(f, 'newAmount');
      const since = str(f, 'since');
      const yearly = num(f, 'yearlyImpact');
      if (oldAmount === null || newAmount === null) break;
      return {
        title: `${merchant} is now ${money(newAmount)}`,
        sentence:
          `It was ${money(oldAmount)}${since ? ` until ${formatShortDate(since)}` : ''}.` +
          (yearly !== null ? ` That is ${money(yearly, true)} more a year.` : ''),
        icon: 'arrowUp',
        actionLabel: 'See the charges',
        askAi: `${merchant} raised its price. Is it still worth keeping, and what are my options?`,
      };
    }
    case 'bill_above_usual': {
      const amount = num(f, 'amount');
      const usual = num(f, 'usualAmount');
      const above = num(f, 'percentAbove');
      const date = str(f, 'date') ?? flag.date;
      if (amount === null || usual === null) break;
      return {
        title: above !== null ? `${merchant} bill is ${percent(above)} above usual` : `${merchant} bill is above usual`,
        sentence: `${money(amount)} on ${formatShortDate(date)}, against a usual ${money(usual)}.`,
        icon: 'invoice',
        actionLabel: 'See the bills',
        askAi: `My latest ${merchant} bill is higher than usual. What could explain it?`,
      };
    }
    case 'duplicate_charge': {
      const amount = num(f, 'amount');
      const dates = strList(f, 'dates');
      const ids = strList(f, 'transactionIds');
      const card = str(f, 'cardLabel');
      if (amount === null) break;
      const times = Math.max(2, dates.length || ids.length);
      const when = [...new Set(dates)].map((d) => formatShortDate(d)).join(' and ');
      return {
        title: `${merchant}: ${money(amount)} charged ${times === 2 ? 'twice' : `${times} times`}`,
        sentence:
          `${when ? `On ${when}` : 'Close together'}${card ? ` on ${card}` : ''}. ` +
          'One may be a hold that drops off; if both post, ask the merchant.',
        icon: 'warning',
        action:
          ids.length > 0
            ? { label: 'See the charges', onClick: () => actions.showTransactions(ids, `${merchant}, possible double charge`, flag.date) }
            : undefined,
        actionLabel: 'See the charges',
        askAi: `I may have been charged twice by ${merchant}. What should I do?`,
      };
    }
    case 'renewal_due': {
      const amount = num(f, 'amount');
      const days = num(f, 'daysUntil');
      const expected = str(f, 'expectedDate') ?? flag.date;
      const cadence = str(f, 'cadence');
      if (amount === null) break;
      return {
        title: `${merchant} renews ${days !== null ? daysAway(days) : `on ${formatShortDate(expected)}`}`,
        sentence: `${money(amount)} is expected on ${formatShortDate(expected)}${cadence ? `, charged ${cadenceLabel(cadence).toLowerCase()}` : ''}. Decide before it charges.`,
        icon: 'calendar',
        actionLabel: 'Review it',
        askAi: `${merchant} renews soon. Help me decide whether to keep it.`,
      };
    }
    case 'fx_fee': {
      const total = num(f, 'total');
      const count = num(f, 'count');
      const month = str(f, 'month');
      const ids = strList(f, 'transactionIds');
      if (total === null) break;
      return {
        title: `${money(total)} in foreign exchange fees`,
        sentence:
          `${count !== null ? `${count} fee ${count === 1 ? 'line' : 'lines'}` : 'Fee lines'} from your bank` +
          `${month ? ` in ${monthYear(month)}` : ''}. A card with no foreign transaction fee would avoid them.`,
        icon: 'exchange',
        action:
          ids.length > 0
            ? { label: 'See the fees', onClick: () => actions.showTransactions(ids, 'Foreign exchange fees', flag.date) }
            : undefined,
        askAi: 'How can I avoid foreign exchange fees on my card purchases?',
      };
    }
    case 'category_high': {
      const category = str(f, 'category') ?? flag.category;
      const amount = num(f, 'amount');
      const average = num(f, 'averageAmount');
      const above = num(f, 'percentAbove');
      const windowDays = num(f, 'windowDays');
      const from = str(f, 'from');
      const to = str(f, 'to');
      if (!category || amount === null || average === null) break;
      const label = context.categoryLabel(category);
      return {
        title: above !== null ? `${label} is ${percent(above)} above your usual` : `${label} is above your usual`,
        sentence: `${money(amount, true)} in the last ${windowDays ?? 30} days, against an average of ${money(average, true)}.`,
        icon: 'chart',
        action: {
          label: `See ${label.toLowerCase()}`,
          onClick: () => actions.showCategory(category, from && to ? { from, to } : null),
        },
        askAi: `My ${label.toLowerCase()} spending is higher than usual. What is driving it?`,
      };
    }
    case 'new_recurring': {
      const amount = num(f, 'amount');
      const cadence = str(f, 'cadence');
      const first = str(f, 'firstChargeDate');
      const yearly = num(f, 'yearlyCost');
      if (amount === null) break;
      return {
        title: `New recurring charge: ${merchant}`,
        sentence:
          `${money(amount)}${perCadence(cadence)}${first ? `, first charged ${formatShortDate(first)}` : ''}.` +
          (yearly !== null ? ` About ${money(yearly, true)} a year.` : ''),
        icon: 'repeat',
        actionLabel: 'Review it',
        askAi: `I have a new recurring charge from ${merchant}. Is it worth keeping?`,
      };
    }
    case 'charged_after_cancel_plan': {
      const lastAmount = num(f, 'lastChargeAmount');
      const lastDate = str(f, 'lastChargeDate') ?? flag.date;
      const charges = num(f, 'chargesSincePlan');
      const total = num(f, 'totalSincePlan');
      if (lastAmount === null) break;
      return {
        title: `${merchant} charged again after you planned to cancel`,
        sentence:
          `${money(lastAmount)} on ${formatShortDate(lastDate)}.` +
          (charges !== null && total !== null
            ? ` ${charges} ${charges === 1 ? 'charge' : 'charges'} totalling ${money(total)} since you marked it.`
            : ''),
        icon: 'alert',
        actionLabel: 'See the charges',
        askAi: `I planned to cancel ${merchant} but it charged again. How do I cancel it?`,
      };
    }
    default:
      break;
  }
  return generic(flag, context);
}

/** One insight card per flag. Dismiss remembers `flag.id`, mute remembers `flag.kind`. */
export function flagToInsight(flag: InsightFlag, context: FlagContext): Insight {
  const t = template(flag, context);
  return {
    id: flag.id,
    kind: flag.kind,
    title: t.title,
    sentence: t.sentence,
    icon: t.icon,
    action: t.action ?? defaultAction(flag, context, t.actionLabel ?? 'Take a look'),
    askAi: t.askAi,
  };
}

export function flagsToInsights(flags: readonly InsightFlag[], context: FlagContext): Insight[] {
  return flags.filter((flag) => !flag.dismissed).map((flag) => flagToInsight(flag, context));
}

/** Short tag for a series row ("Price up $3.00", "Renews in 7 days"). */
export function flagShortLabel(flag: InsightFlag): string {
  const f = flag.facts ?? {};
  const money = (value: number) => formatMoney(value, flag.currency);
  switch (flag.kind) {
    case 'price_increase': {
      const increase = num(f, 'increase');
      const since = str(f, 'since');
      if (increase === null) return 'Price went up';
      return `Price up ${money(increase)}${since ? ` since ${formatShortDate(since)}` : ''}`;
    }
    case 'bill_above_usual': {
      const amount = num(f, 'amount');
      const usual = num(f, 'usualAmount');
      return amount !== null && usual !== null ? `${money(amount - usual)} above usual` : 'Above usual';
    }
    case 'renewal_due': {
      const days = num(f, 'daysUntil');
      return days !== null ? `Renews ${daysAway(days)}` : 'Renews soon';
    }
    case 'new_recurring':
      return 'New';
    case 'charged_after_cancel_plan':
      return 'Charged after your cancel plan';
    case 'duplicate_charge':
      return 'Possible double charge';
    default:
      return humanizeKind(flag.kind);
  }
}

export interface SavingsLine {
  key: string;
  label: string;
  amount: number;
  /** 'year': every year while it lasts. 'once': a one-off. */
  per: 'year' | 'once';
}

/**
 * Where the flagged amount comes from, one line per flag in the main
 * currency (same rules as the backend's `savings`: each series once for the
 * yearly part).
 */
export function savingsLines(
  flags: readonly InsightFlag[],
  seriesById: ReadonlyMap<string, RecurringSeries>,
  currency: string,
): SavingsLine[] {
  const lines: SavingsLine[] = [];
  const seenSeries = new Set<string>();
  for (const flag of flags) {
    if (flag.dismissed || flag.currency !== currency) continue;
    const f = flag.facts ?? {};
    const merchant = flag.merchant ?? 'A charge';
    const series = flag.seriesId ? seriesById.get(flag.seriesId) : undefined;
    const once = (label: string, amount: number | null) => {
      if (amount !== null && amount > 0) lines.push({ key: flag.id, label, amount, per: 'once' });
    };
    const yearly = (label: string, amount: number | null | undefined) => {
      const seriesKey = flag.seriesId ?? flag.id;
      if (amount == null || !(amount > 0) || seenSeries.has(seriesKey)) return;
      seenSeries.add(seriesKey);
      lines.push({ key: flag.id, label, amount, per: 'year' });
    };
    switch (flag.kind) {
      case 'price_increase':
        yearly(`${merchant} price increase`, num(f, 'yearlyImpact'));
        break;
      case 'renewal_due':
        yearly(`Skip the ${merchant} renewal`, series?.yearlyCost ?? num(f, 'amount'));
        break;
      case 'new_recurring':
        yearly(`${merchant}, new recurring charge`, num(f, 'yearlyCost') ?? series?.yearlyCost);
        break;
      case 'charged_after_cancel_plan':
        yearly(`${merchant}, still charging`, num(f, 'yearlyCost') ?? series?.yearlyCost);
        break;
      case 'duplicate_charge': {
        const amount = num(f, 'amount');
        const copies = Math.max(1, Math.max(strList(f, 'dates').length, strList(f, 'transactionIds').length) - 1);
        once(`${merchant}, possible double charge`, amount === null ? null : amount * copies);
        break;
      }
      case 'bill_above_usual': {
        const amount = num(f, 'amount');
        const usual = num(f, 'usualAmount');
        once(`${merchant} back to your usual bill`, amount !== null && usual !== null ? amount - usual : null);
        break;
      }
      case 'fx_fee':
        once('Foreign exchange fees', num(f, 'total'));
        break;
      default:
        break;
    }
  }
  return lines;
}

/** Prefix of the dismissed-insight key that hides one recurring series ("Not a subscription"). */
export const NOT_SUBSCRIPTION_PREFIX = 'not_subscription:';

/**
 * Key stored in the shared insight preferences (`dismissed`) when the user
 * says a detected series is not a subscription. It follows the insight id
 * rules of `POST /insights/preferences`, syncs like any dismissal and comes
 * back with "Restore dismissed insights" in Settings.
 */
export function notSubscriptionKey(seriesId: string): string {
  return `${NOT_SUBSCRIPTION_PREFIX}${seriesId}`;
}

/**
 * The recurring response without the series the user marked "Not a
 * subscription": their rows, upcoming charges and flags are left out and the
 * flagged totals are lowered by what those flags contributed.
 *
 * A current backend does this itself and lists those series in `hidden`; the
 * filtering here then finds nothing to remove, and still covers an older
 * backend and the moment between the user's tap and the next response.
 * `hidden` is both sets, without a series the user has just brought back.
 */
export function withoutHiddenSeries(
  data: RecurringResponse,
  dismissed: readonly string[],
): { data: RecurringResponse; hidden: RecurringSeries[] } {
  const marked = (s: RecurringSeries) => dismissed.includes(notSubscriptionKey(s.id));
  const local = data.recurring.filter(marked);
  const localIds = new Set(local.map((s) => s.id));
  const hidden = [...local, ...(data.hidden ?? []).filter((s) => marked(s) && !localIds.has(s.id))];
  if (local.length === 0) return { data, hidden };
  const ids = localIds;
  const isHidden = (seriesId: string | null) => seriesId !== null && ids.has(seriesId);

  const { savings } = data;
  const seriesById = new Map(data.recurring.map((s) => [s.id, s]));
  const flagById = new Map(data.flags.map((flag) => [flag.id, flag]));
  let yearly = 0;
  let oneOff = 0;
  const flaggedHidden = new Set<string>();
  for (const line of savingsLines(data.flags, seriesById, savings.currency)) {
    const seriesId = flagById.get(line.key)?.seriesId ?? null;
    if (!isHidden(seriesId)) continue;
    if (line.per === 'year') {
      yearly += line.amount;
      flaggedHidden.add(seriesId as string);
    } else {
      oneOff += line.amount;
    }
  }
  const planned = local
    .filter((s) => s.plannedCancel !== null && s.status === 'active' && s.currency === savings.currency)
    .reduce((sum, s) => sum + s.yearlyCost, 0);
  const lower = (total: number, by: number) => Math.max(0, Math.round((total - by) * 100) / 100);

  return {
    hidden,
    data: {
      ...data,
      recurring: data.recurring.filter((s) => !ids.has(s.id)),
      upcoming: data.upcoming.filter((u) => !ids.has(u.seriesId)),
      flags: data.flags.filter((flag) => !isHidden(flag.seriesId)),
      savings: {
        ...savings,
        yearly: lower(savings.yearly, yearly),
        oneOff: lower(savings.oneOff, oneOff),
        plannedCancelYearly: lower(savings.plannedCancelYearly, planned),
        flaggedSeries: Math.max(0, savings.flaggedSeries - flaggedHidden.size),
      },
    },
  };
}
