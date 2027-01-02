/**
 * Redesign spending endpoints (date range, recurring charges, cancel plans).
 * Kept apart from `services/spending.ts` so the summary / kiosk / widget
 * client stays untouched.
 *
 * These endpoints may not be deployed yet: `isEndpointMissing(error)` tells a
 * 404 apart from a real failure so the page can fall back instead of breaking.
 */
import { apiRequest } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import type {
  CancelPlanResponse,
  PeriodSelection,
  DateRange,
  RecurringResponse,
  SpendingMonthly,
  SpendingPeriod,
  SpendingReview,
} from '@/features/spending/periodContract';

/** Accounts left out of the answer. */
type Excluded = readonly string[];
const without = (exclude: Excluded): Record<string, string> => (exclude.length > 0 ? { exclude: exclude.join(',') } : {});

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

/** True when the API answered 404: the endpoint is not deployed on this backend. */
export function isEndpointMissing(error: unknown): boolean {
  return isApiError(error) && error.status === 404;
}

export async function getSpendingPeriod(
  selection: PeriodSelection,
  tz: string,
  signal?: AbortSignal,
  exclude: Excluded = [],
): Promise<SpendingPeriod> {
  const query =
    selection.preset === 'custom'
      ? { preset: 'custom', from: selection.from, to: selection.to, compare: 'previous', tz }
      : { preset: selection.preset, compare: 'previous', tz };
  const res = await apiRequest<SpendingPeriod>('/spending/period', {
    query: { ...query, ...without(exclude) },
    signal,
    fallbackMessage: 'Failed to load spending for this period',
  });
  return required(res, 'Failed to load spending for this period');
}

export async function getRecurring(tz: string, signal?: AbortSignal, exclude: Excluded = []): Promise<RecurringResponse> {
  const res = await apiRequest<RecurringResponse>('/spending/recurring', {
    query: { tz, ...without(exclude) },
    signal,
    fallbackMessage: 'Failed to load recurring charges',
  });
  return required(res, 'Failed to load recurring charges');
}

/** Spend per month and category for the last `months` months (the newest is the current one). */
export async function getSpendingMonthly(
  tz: string,
  months = 12,
  signal?: AbortSignal,
  exclude: Excluded = [],
): Promise<SpendingMonthly> {
  const res = await apiRequest<SpendingMonthly>('/spending/monthly', {
    query: { months: String(months), tz, ...without(exclude) },
    signal,
    fallbackMessage: 'Failed to load spending by month',
  });
  return required(res, 'Failed to load spending by month');
}

/** What was invested, the largest purchases, how investments moved and missing statements for a range. */
export async function getSpendingReview(
  range: Pick<DateRange, 'from' | 'to'>,
  compare: Pick<DateRange, 'from' | 'to'> | null,
  signal?: AbortSignal,
  exclude: Excluded = [],
): Promise<SpendingReview> {
  const res = await apiRequest<SpendingReview>('/spending/review', {
    query: {
      from: range.from,
      to: range.to,
      ...(compare ? { compareFrom: compare.from, compareTo: compare.to } : {}),
      ...without(exclude),
    },
    signal,
    fallbackMessage: 'Failed to load the review of this period',
  });
  return required(res, 'Failed to load the review of this period');
}

/** Mark or unmark a series "plan to cancel". Nothing is cancelled anywhere; it is a note. */
export async function setCancelPlan(seriesId: string, planned: boolean, tz: string): Promise<CancelPlanResponse> {
  const res = await apiRequest<CancelPlanResponse>('/spending/recurring/cancel-plan', {
    method: 'POST',
    query: { tz },
    body: { seriesId, planned },
    fallbackMessage: 'Failed to save the cancel plan',
  });
  return required(res, 'Failed to save the cancel plan');
}

/** The currency every total is shown in, here and wherever else spending is read. */
export async function setCurrency(currency: string): Promise<void> {
  await apiRequest('/spending/period', { method: 'PUT', body: { currency }, fallbackMessage: 'Failed to save the currency' });
}

export const spendingPeriodService = {
  setCurrency,
  getSpendingPeriod,
  getRecurring,
  getSpendingMonthly,
  getSpendingReview,
  setCancelPlan,
};
