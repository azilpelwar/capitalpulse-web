/**
 * The fact pack of the Spending page's "Worth a look": the flags the backend
 * raised plus background the model may use to explain them (month and
 * category totals against the user's own average, this month's largest
 * merchants, recurring charges). Pure; categories, merchants, cadences and
 * flag kinds are whatever the data holds.
 */
import { fact, factIdPart, factItem, kindNote, valuesFromFact, volatile } from '@/features/insights/smartInsights';
import type { FactItem, FactPack } from '@/services/smartInsights';
import type { InsightFlag, RecurringResponse, SpendingMonthly, SpendingPeriod } from '@/features/spending/periodContract';

const MAX_FLAGS = 20;
const TOP_CATEGORIES = 8;
const TOP_MERCHANTS = 10;
const TOP_SERIES = 8;

export function buildSpendingFactPack(input: {
  recurring: RecurringResponse | null;
  /** Month-by-month totals; null while loading or when the endpoint is missing. */
  monthly: SpendingMonthly | null;
  /** The current month's period, and only that one: other ranges are the user's view, not facts about now. */
  thisMonth: SpendingPeriod | null;
  categoryLabel: (category: string | null | undefined) => string;
}): FactPack | null {
  const { recurring, monthly, thisMonth, categoryLabel } = input;
  const currency = recurring?.currency ?? monthly?.currency ?? thisMonth?.currency;
  if (!currency) return null;
  const items: FactItem[] = [];

  const flags: InsightFlag[] = (recurring?.flags ?? []).filter((flag) => !flag.dismissed).slice(0, MAX_FLAGS);
  for (const flag of flags) {
    items.push(
      factItem(
        flag.id,
        flag.kind,
        kindNote(flag.kind),
        [
          fact.text('merchant', flag.merchant),
          flag.category ? fact.text('category', categoryLabel(flag.category)) : null,
          fact.date('date', flag.date),
          ...valuesFromFact(
            // The category key is internal; its label is already listed.
            Object.fromEntries(Object.entries(flag.facts ?? {}).filter(([key]) => key !== 'category' && key !== 'merchant')),
            flag.currency,
          ),
        ],
        true,
      ),
    );
  }

  if (monthly && monthly.months.length > 0) {
    const last = monthly.months.length - 1;
    const currentMonth = monthly.months[last]!;
    const previousMonth = last > 0 ? monthly.months[last - 1]! : null;
    items.push(
      factItem('spend:months', 'month_total', 'total spending by month; the current month is not finished', [
        fact.date('current month', currentMonth),
        fact.money('spent so far in the current month', monthly.totals[last], monthly.currency),
        previousMonth ? fact.date('last finished month', previousMonth) : null,
        previousMonth ? fact.money('spent in the last finished month', monthly.totals[last - 1], monthly.currency) : null,
        fact.money('average finished month', monthly.monthlyAverage, monthly.currency),
        monthly.averagedMonths > 0 ? fact.count('finished months in that average', monthly.averagedMonths) : null,
      ]),
    );
    const categories = [...monthly.categories]
      .sort(
        (a, b) =>
          Math.max(b.totals[last] ?? 0, b.monthlyAverage ?? 0) - Math.max(a.totals[last] ?? 0, a.monthlyAverage ?? 0) ||
          a.category.localeCompare(b.category),
      )
      .slice(0, TOP_CATEGORIES);
    for (const category of categories) {
      items.push(
        factItem(`spend_category:${factIdPart(category.category)}`, 'category_trend', 'one spending category by month', [
          fact.text('category', categoryLabel(category.category)),
          fact.money('spent so far in the current month', category.totals[last], monthly.currency),
          fact.count('purchases so far in the current month', category.counts[last]),
          previousMonth ? fact.money('spent in the last finished month', category.totals[last - 1], monthly.currency) : null,
          fact.money('average finished month', category.monthlyAverage, monthly.currency),
        ]),
      );
    }
  }

  if (thisMonth) {
    items.push(
      factItem('spend:this_month', 'month_so_far', 'the current month so far', [
        fact.money('spent (purchases minus refunds)', thisMonth.totals.spend, thisMonth.currency),
        fact.count('purchases', thisMonth.totals.count),
        thisMonth.totals.refunds > 0 ? fact.money('refunds', thisMonth.totals.refunds, thisMonth.currency) : null,
        thisMonth.totals.moneyInCount > 0 ? fact.money('money in', thisMonth.totals.moneyIn, thisMonth.currency) : null,
        thisMonth.previousTotals && thisMonth.previous?.coverage !== 'none'
          ? fact.money('spent in the same days of the month before', thisMonth.previousTotals.spend, thisMonth.currency)
          : null,
        // The calendar moving on is not a change the user made.
        volatile(fact.count('days of the month so far', thisMonth.period.days)),
      ]),
    );
    const merchants = [...thisMonth.byMerchant]
      .sort((a, b) => b.total - a.total || a.merchantKey.localeCompare(b.merchantKey))
      .slice(0, TOP_MERCHANTS);
    for (const merchant of merchants) {
      items.push(
        factItem(`merchant:${factIdPart(merchant.merchantKey)}`, 'top_merchant', 'one of the largest merchants of the current month', [
          fact.text('merchant', merchant.merchant),
          fact.text('category', categoryLabel(merchant.category)),
          fact.money('spent so far in the current month', merchant.total, thisMonth.currency),
          fact.count('purchases so far in the current month', merchant.count),
          merchant.previousTotal !== null
            ? fact.money('spent in the same days of the month before', merchant.previousTotal, thisMonth.currency)
            : null,
        ]),
      );
    }
  }

  if (recurring) {
    const active = recurring.recurring.filter((series) => series.status === 'active');
    const sameCurrency = active.filter((series) => series.currency === recurring.currency);
    if (active.length > 0) {
      items.push(
        factItem('recurring:all', 'recurring_total', 'all recurring charges (subscriptions and bills) found', [
          fact.count('active recurring charges', active.length),
          fact.money('together per month', sameCurrency.reduce((sum, series) => sum + series.monthlyEquivalent, 0), recurring.currency),
          fact.money('together per year', sameCurrency.reduce((sum, series) => sum + series.yearlyCost, 0), recurring.currency),
          recurring.savings.yearly > 0 ? fact.money('yearly amount the flags above point at', recurring.savings.yearly, recurring.savings.currency) : null,
          recurring.savings.plannedCancelYearly > 0
            ? fact.money('yearly amount of charges the user plans to cancel', recurring.savings.plannedCancelYearly, recurring.savings.currency)
            : null,
        ]),
      );
    }
    const largest = [...active].sort((a, b) => b.yearlyCost - a.yearlyCost || a.id.localeCompare(b.id)).slice(0, TOP_SERIES);
    for (const series of largest) {
      items.push(
        factItem(`recurring:${factIdPart(series.id)}`, 'recurring_charge', 'one recurring charge', [
          fact.text('merchant', series.merchant),
          fact.text('category', categoryLabel(series.category)),
          fact.text('how often', series.cadence),
          fact.money('usual amount', series.typicalAmount, series.currency),
          fact.money('per year', series.yearlyCost, series.currency),
          fact.date('first charged', series.firstChargeDate),
          fact.date('next expected', series.expectedNextDate),
          series.plannedCancel ? fact.text('user plans to cancel', 'yes') : null,
        ]),
      );
    }
  }

  return items.length > 0 ? { page: 'spending', topic: 'spending', currency, items } : null;
}
