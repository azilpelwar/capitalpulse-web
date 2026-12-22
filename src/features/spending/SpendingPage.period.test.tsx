import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setAmountsHidden } from '@/design/amountVisibility';
import {
  DUPLICATE_FLAG,
  PRICE_FLAG,
  RENEWAL_FLAG,
  STREAM_ID,
  makeFlag,
  makePeriod,
  makeRecurring,
} from '@/features/spending/periodTestFixtures';
import { makeSummary } from '@/features/spending/testFixtures';

const getSpendingSummary = vi.fn();
const setMerchantCategory = vi.fn();
vi.mock('@/services/spending', () => ({
  spendingService: {
    listLeftOut: () => Promise.resolve(null),
    listMatches: () => Promise.reject(new Error('Not found')),
    getSpendingSummary: (...a: unknown[]) => getSpendingSummary(...a),
    setMerchantCategory: (...a: unknown[]) => setMerchantCategory(...a),
    syncSpendingTransactions: vi.fn(),
  },
}));

const getSpendingPeriod = vi.fn();
const getRecurring = vi.fn();
const setCancelPlan = vi.fn();
vi.mock('@/services/spendingPeriod', () => ({
  isEndpointMissing: (error: unknown) => (error as { status?: number } | null)?.status === 404,
  spendingPeriodService: {
    getSpendingPeriod: (...a: unknown[]) => getSpendingPeriod(...a),
    getRecurring: (...a: unknown[]) => getRecurring(...a),
    setCancelPlan: (...a: unknown[]) => setCancelPlan(...a),
  },
}));

const getPreferences = vi.fn();
const updatePreference = vi.fn();
vi.mock('@/services/insightPreferences', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/insightPreferences')>();
  return {
    ...actual,
    insightPreferencesService: {
      get: (...a: unknown[]) => getPreferences(...a),
      update: (...a: unknown[]) => updatePreference(...a),
    },
  };
});

import SpendingPage from '@/features/spending/SpendingPage';
import { resetInsightPreferencesStore } from '@/hooks/useInsightPreferences';

const notFound = () => Object.assign(new Error('Not found'), { status: 404 });

function renderPage() {
  return render(
    <MemoryRouter>
      <SpendingPage />
    </MemoryRouter>,
  );
}

describe('SpendingPage with the period and recurring endpoints', () => {
  beforeEach(() => {
    resetInsightPreferencesStore();
    getSpendingSummary.mockResolvedValue(makeSummary());
    getSpendingPeriod.mockResolvedValue(makePeriod());
    getRecurring.mockResolvedValue(makeRecurring());
    getPreferences.mockResolvedValue({ preferences: { dismissed: [], muted: [] }, source: 'server' });
    updatePreference.mockImplementation((action: string, key: string) =>
      Promise.resolve({
        preferences: action === 'dismiss' ? { dismissed: [key], muted: [] } : action === 'mute' ? { dismissed: [], muted: [key] } : { dismissed: [], muted: [] },
        source: 'server',
      }),
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
    setAmountsHidden(false);
  });

  it('leads with the spend of the period and its change against the previous one', async () => {
    renderPage();
    expect(await screen.findByTestId('month-total')).toHaveTextContent('$162.19');
    expect(screen.getByText('Spent so far in December')).toBeInTheDocument();
    expect(screen.getByTestId('month-delta')).toHaveTextContent('$94 more than Nov 1 – Nov 14 (139%)');
    expect(screen.getByTestId('daily-average')).toHaveTextContent('$12');
    expect(screen.getByTestId('on-pace')).toHaveTextContent('$359');
    expect(screen.getByTestId('date-range-summary')).toHaveTextContent('compared with Nov 1 – Nov 14, 2026');
    expect(screen.getByTestId('running-total')).toBeInTheDocument();
    // The summary's "today" and "last 7 days" belong to the fallback view only.
    expect(screen.queryByTestId('today-total')).not.toBeInTheDocument();
    // Freshness stays.
    expect(screen.getByRole('list', { name: 'Data sources' })).toHaveTextContent('Example Bank (Plaid)');

    expect(getSpendingPeriod.mock.calls[0]?.[0]).toEqual({ preset: 'this_month' });
    expect(typeof getSpendingPeriod.mock.calls[0]?.[1]).toBe('string');
  });

  it('shows categories with their change, merchants, cards and the daily chart with the comparison', async () => {
    renderPage();
    const dining = await screen.findByTestId('category-row-dining');
    expect(dining).toHaveTextContent('Dining');
    expect(dining).toHaveTextContent('nothing in November');
    expect(screen.getByTestId('category-row-groceries')).toHaveTextContent('$10 more than November');
    expect(screen.getByTestId('category-row-subscriptions')).toHaveTextContent('same as November');
    expect(screen.getByRole('list', { name: 'Top merchants' })).toHaveTextContent('Example Cafe');
    expect(screen.getByRole('list', { name: 'Spending by card' })).toHaveTextContent('Example Bank ••1111');

    const chart = screen.getByTestId('daily-chart');
    expect(chart.querySelectorAll('[data-bar]')).toHaveLength(14);
    expect(chart.querySelectorAll('[data-series="compare"]')).toHaveLength(14);
    expect(within(chart).getByRole('button', { name: /Dec 10, 2026: CA\$84\.20, November: CA\$0\.00/ })).toBeInTheDocument();
  });

  it('loads another range when the date range changes', async () => {
    renderPage();
    await screen.findByTestId('month-total');
    getSpendingPeriod.mockResolvedValue(
      makePeriod({
        preset: 'last_month',
        period: { from: '2026-11-01', to: '2026-11-30', days: 30 },
        previous: { from: '2026-10-01', to: '2026-10-31', days: 31, coverage: 'partial' },
        totals: { spend: 900, count: 20, refunds: 0, moneyIn: 0, moneyInCount: 0 },
        moneyIn: [],
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Last month' }));
    expect(await screen.findByText('Spent in November')).toBeInTheDocument();
    expect(getSpendingPeriod).toHaveBeenLastCalledWith({ preset: 'last_month' }, expect.any(String), expect.anything());
    expect(screen.getByTestId('month-total')).toHaveTextContent('$900.00');
    // A previous period the history only partly covers is not shown as a rise.
    expect(screen.getByTestId('month-delta')).toHaveTextContent('no fair comparison yet');
    expect(screen.queryByTestId('on-pace')).not.toBeInTheDocument();
  });

  it('filters the chart and the purchases when a category is picked, and searches', async () => {
    renderPage();
    const purchases = await screen.findByTestId('purchases');
    expect(screen.getByTestId('purchases-count')).toHaveTextContent('5 purchases · Dec 1 – Dec 14, 2026');
    // Grouped by day, with the day's total.
    const headings = within(purchases).getAllByTestId('day-heading');
    expect(headings).toHaveLength(3);
    expect(headings[1]).toHaveTextContent('2 purchases · $84.20');

    fireEvent.click(within(screen.getByTestId('category-row-dining')).getByRole('button'));
    expect(screen.getByTestId('purchases-count')).toHaveTextContent('2 of 5 purchases');
    expect(within(purchases).queryByText('Example Grocer')).not.toBeInTheDocument();
    expect(screen.getByTestId('daily-chart-note')).toHaveTextContent('Showing Dining: $84 on 1 day.');
    expect(screen.getByLabelText('Filter by category')).toHaveValue('dining');

    fireEvent.click(screen.getByRole('button', { name: /Clear category filter/ }));
    expect(screen.getByTestId('purchases-count')).toHaveTextContent('5 purchases');

    fireEvent.change(screen.getByLabelText('Search purchases'), { target: { value: 'sample card' } });
    expect(screen.getByTestId('purchases-count')).toHaveTextContent('2 of 5 purchases');
    fireEvent.change(screen.getByLabelText('Search purchases'), { target: { value: 'nothing like this' } });
    expect(within(purchases).getByText(/No purchases match/)).toBeInTheDocument();
  });

  it('keeps category editing on a purchase and reloads the period', async () => {
    setMerchantCategory.mockResolvedValue({ updated: 2 });
    renderPage();
    fireEvent.change((await screen.findAllByLabelText('Category for Example Cafe'))[0]!, { target: { value: 'groceries' } });
    await waitFor(() => expect(setMerchantCategory).toHaveBeenCalledWith('Example Cafe', 'groceries'));
    await waitFor(() => expect(getSpendingPeriod).toHaveBeenCalledTimes(2));
    expect(getSpendingSummary).toHaveBeenCalledTimes(2);
  });

  it('shows insight cards from the flags; the action filters the list to those charges', async () => {
    renderPage();
    const section = await screen.findByTestId('worth-a-look');
    expect(section).toHaveTextContent('Example Cloud Storage renews in 7 days');
    expect(section).toHaveTextContent('Example Cafe: $42.10 charged twice');
    expect(section).toHaveTextContent('Example Stream is now $17.99');
    expect(within(section).getAllByRole('link', { name: 'Ask AI' })[0]).toHaveAttribute('href', expect.stringContaining('/chat?q='));

    fireEvent.click(within(section).getAllByRole('button', { name: 'See the charges' })[0]!);
    expect(screen.getByTestId('purchases-count')).toHaveTextContent('2 of 5 purchases');
    expect(screen.getByRole('button', { name: /Example Cafe, possible double charge/ })).toBeInTheDocument();

    // A series insight opens that series' review instead.
    fireEvent.click(within(section).getAllByRole('button', { name: 'See the charges' })[1]!);
    expect(screen.getByTestId('series-review')).toHaveTextContent('Fixed price, now $17.99');
  });

  it('dismisses by flag id, mutes by kind, and can undo', async () => {
    renderPage();
    const section = await screen.findByTestId('worth-a-look');
    fireEvent.click(within(section).getAllByRole('button', { name: 'Dismiss' })[0]!);
    await waitFor(() => expect(updatePreference).toHaveBeenCalledWith('dismiss', RENEWAL_FLAG.id));
    expect(section).not.toHaveTextContent('renews in 7 days');
    expect(within(section).getByRole('status')).toHaveTextContent('1 hidden');

    fireEvent.click(within(section).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(updatePreference).toHaveBeenCalledWith('restore', RENEWAL_FLAG.id));
    await waitFor(() => expect(section).toHaveTextContent('renews in 7 days'));

    fireEvent.click(within(section).getAllByRole('button', { name: 'More options' })[1]!);
    fireEvent.click(screen.getByRole('menuitem', { name: "Don't show this kind again" }));
    await waitFor(() => expect(updatePreference).toHaveBeenCalledWith('mute', 'duplicate_charge'));
    expect(section).not.toHaveTextContent('charged twice');
  });

  it('renders a flag kind it does not know instead of crashing', async () => {
    getRecurring.mockResolvedValue(
      makeRecurring({ flags: [makeFlag('loyalty_points_expiring', { amount: 25, extra: [1, 2] }), PRICE_FLAG] }),
    );
    renderPage();
    const section = await screen.findByTestId('worth-a-look');
    expect(section).toHaveTextContent('Loyalty points expiring: Example Cafe');
    expect(section).toHaveTextContent('We noticed this on Dec 10 in Dining. Amount: $25.00.');
  });

  it('masks the headline, the insight sentences, the categories and the purchases when amounts are hidden', async () => {
    renderPage();
    const section = await screen.findByTestId('worth-a-look');
    expect(section).toHaveTextContent('$42.10');

    fireEvent.click(screen.getAllByRole('button', { name: 'Hide amounts' })[0]!);
    await waitFor(() => expect(section).not.toHaveTextContent('$42.10'));
    expect(section).toHaveTextContent('Example Cafe: $•••• charged twice');
    expect(section.textContent).not.toMatch(/\$\s?\d/);
    expect(screen.getByTestId('month-total')).toHaveTextContent('$••••');
    for (const id of ['month-delta', 'daily-average', 'on-pace', 'category-row-dining', 'purchases', 'savings-finder', 'money-in', 'daily-chart']) {
      expect(screen.getByTestId(id).textContent, id).not.toMatch(/\$\s?\d/);
    }
    expect(screen.getByRole('list', { name: 'Top merchants' }).textContent).not.toMatch(/\$\s?\d/);
    expect(screen.getByRole('list', { name: 'Spending by card' }).textContent).not.toMatch(/\$\s?\d/);
  });

  it('saves a cancel plan, shows the planned state and undoes it', async () => {
    setCancelPlan.mockResolvedValueOnce({ seriesId: STREAM_ID, plannedCancel: { plannedAt: '2026-12-14T15:00:00.000Z' } });
    renderPage();
    const plan = await screen.findByRole('button', { name: 'Plan to cancel Example Stream' });
    // The page reloads the recurring data after a change; the server then reports the plan too.
    getRecurring.mockResolvedValue(
      makeRecurring({
        recurring: makeRecurring().recurring.map((s) =>
          s.id === STREAM_ID ? { ...s, plannedCancel: { plannedAt: '2026-12-14T15:00:00.000Z' } } : s,
        ),
        savings: { currency: 'CAD', yearly: 135, oneOff: 42.1, plannedCancelYearly: 215.88, flaggedSeries: 2, otherCurrencies: [] },
      }),
    );
    fireEvent.click(plan);
    await waitFor(() => expect(setCancelPlan).toHaveBeenCalledWith(STREAM_ID, true, expect.any(String)));
    const undo = await screen.findByRole('button', { name: 'Undo cancel plan Example Stream' });
    expect(screen.getByTestId(`series-${STREAM_ID}`)).toHaveTextContent('Planning to cancel');
    expect(screen.getByTestId('planned-cancel-total')).toHaveTextContent('$216 a year');

    setCancelPlan.mockResolvedValueOnce({ seriesId: STREAM_ID, plannedCancel: null });
    getRecurring.mockResolvedValue(makeRecurring());
    fireEvent.click(undo);
    await waitFor(() => expect(setCancelPlan).toHaveBeenLastCalledWith(STREAM_ID, false, expect.any(String)));
    expect(await screen.findByRole('button', { name: 'Plan to cancel Example Stream' })).toBeInTheDocument();
  });

  it('falls back to the summary when the period endpoint is not deployed (404)', async () => {
    getSpendingPeriod.mockRejectedValue(notFound());
    getRecurring.mockRejectedValue(notFound());
    renderPage();
    expect(await screen.findByTestId('month-total')).toHaveTextContent('$1,234.56');
    expect(screen.getByText('December 2026 so far')).toBeInTheDocument();
    expect(screen.getByTestId('month-delta')).toHaveTextContent('$235 more than this point last month');
    expect(screen.getByTestId('today-total')).toHaveTextContent('$42.50');
    expect(screen.queryByTestId('date-range')).not.toBeInTheDocument();
    expect(screen.queryByTestId('savings-finder')).not.toBeInTheDocument();
    expect(screen.queryByTestId('worth-a-look')).not.toBeInTheDocument();
    expect(screen.queryByTestId('recurring-error')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('purchases')).toHaveTextContent('Example Grocer');
    expect(screen.getByTestId('purchases')).toHaveTextContent('most recent purchases');
  });

  it('keeps the period view when only the recurring endpoint is missing', async () => {
    getRecurring.mockRejectedValue(notFound());
    renderPage();
    expect(await screen.findByTestId('month-total')).toHaveTextContent('$162.19');
    expect(screen.getByTestId('date-range')).toBeInTheDocument();
    expect(screen.queryByTestId('savings-finder')).not.toBeInTheDocument();
    expect(screen.queryByTestId('worth-a-look')).not.toBeInTheDocument();
    expect(screen.queryByTestId('recurring-error')).not.toBeInTheDocument();
  });

  it('does not break when the recurring request fails, and offers a retry', async () => {
    getRecurring.mockRejectedValueOnce(new Error('502 Bad Gateway <html>'));
    renderPage();
    expect(await screen.findByTestId('month-total')).toHaveTextContent('$162.19');
    const note = await screen.findByTestId('recurring-error');
    expect(note).toHaveTextContent("Couldn't load recurring charges.");
    expect(screen.queryByText(/Bad Gateway/)).not.toBeInTheDocument();
    fireEvent.click(within(note).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('savings-finder')).toBeInTheDocument();
  });

  it('shows this month from the summary, with a retry, when the period request fails', async () => {
    getSpendingPeriod.mockRejectedValueOnce(new Error('500 stack trace'));
    renderPage();
    expect(await screen.findByText(/Couldn't load this period/)).toHaveTextContent('Showing this month in the meantime.');
    expect(screen.queryByText(/stack trace/)).not.toBeInTheDocument();
    expect(screen.getByTestId('month-total')).toHaveTextContent('$1,234.56');
    // The range control stays: the endpoint exists, it only failed.
    expect(screen.getByTestId('date-range')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]!);
    await waitFor(() => expect(screen.getByTestId('month-total')).toHaveTextContent('$162.19'));
  });

  it('lists other-currency spend apart and money in without subtracting it', async () => {
    getSpendingPeriod.mockResolvedValue(
      makePeriod({ otherCurrencies: [{ currency: 'USD', spend: 45, previousSpend: null, moneyIn: 10 }] }),
    );
    renderPage();
    expect(await screen.findByTestId('other-currencies')).toHaveTextContent('$45.00 USD in this period in other currencies');
    const moneyIn = screen.getByTestId('money-in');
    expect(moneyIn).toHaveTextContent('$3,000.00');
    expect(moneyIn).toHaveTextContent('none of this is subtracted from spending');
    expect(moneyIn).toHaveTextContent('USD');
    expect(screen.getByTestId('month-total')).toHaveTextContent('$162.19');
  });

  it('uses the dismissed flag id that the duplicate flag carries', () => {
    // Ids go to POST /insights/preferences as they are: letters, digits and _ - . :
    for (const flag of [DUPLICATE_FLAG, PRICE_FLAG, RENEWAL_FLAG]) expect(flag.id).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/);
  });
});
