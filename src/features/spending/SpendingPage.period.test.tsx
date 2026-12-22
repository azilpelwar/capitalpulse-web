import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setAmountsHidden } from '@/design/amountVisibility';
import { chartMock } from '@/test/lightweightChartsMock';
import {
  CLOUD_ID,
  DUPLICATE_FLAG,
  PRICE_FLAG,
  RENEWAL_FLAG,
  STREAM_ID,
  makeFlag,
  makePeriod,
  makeRecurring,
} from '@/features/spending/periodTestFixtures';
import { makeSummary } from '@/features/spending/testFixtures';

vi.mock('lightweight-charts', async () => (await import('@/test/lightweightChartsMock')).lightweightChartsModule());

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
const getSpendingMonthly = vi.fn();
vi.mock('@/services/spendingPeriod', () => ({
  isEndpointMissing: (error: unknown) => (error as { status?: number } | null)?.status === 404,
  spendingPeriodService: {
    getSpendingPeriod: (...a: unknown[]) => getSpendingPeriod(...a),
    getRecurring: (...a: unknown[]) => getRecurring(...a),
    getSpendingMonthly: (...a: unknown[]) => getSpendingMonthly(...a),
    setCancelPlan: (...a: unknown[]) => setCancelPlan(...a),
  },
}));

const getInstitutions = vi.fn();
vi.mock('@/services/institutions', () => ({
  institutionsService: { getInstitutions: (...a: unknown[]) => getInstitutions(...a) },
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
import { TEST_INSTITUTIONS } from '@/features/connections/testCatalog';
import { resetCatalogCache } from '@/features/connections/useCatalog';
import { resetInsightPreferencesStore } from '@/hooks/useInsightPreferences';

const notFound = () => Object.assign(new Error('Not found'), { status: 404 });

function renderPage() {
  return render(
    <MemoryRouter>
      <SpendingPage />
    </MemoryRouter>,
  );
}

/** The page's own tabs: Activity, Recurring, To review. */
async function openTab(name: RegExp) {
  fireEvent.click(await screen.findByRole('radio', { name }));
}

/** The hero's one chart: the running total, or the day-by-day bars. */
async function showDayByDay() {
  fireEvent.click(await screen.findByRole('radio', { name: 'Day by day' }));
  return screen.findByTestId('daily-chart');
}

describe('SpendingPage with the period and recurring endpoints', () => {
  beforeEach(() => {
    chartMock.reset();
    resetInsightPreferencesStore();
    resetCatalogCache();
    getInstitutions.mockResolvedValue([]);
    getSpendingSummary.mockResolvedValue(makeSummary());
    getSpendingPeriod.mockResolvedValue(makePeriod());
    getRecurring.mockResolvedValue(makeRecurring());
    getSpendingMonthly.mockRejectedValue(notFound());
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
    // Merchants and cards no longer have cards of their own: cards are chips on the purchases.
    expect(screen.queryByRole('list', { name: 'Top merchants' })).not.toBeInTheDocument();
    expect(screen.getByTestId('purchase-chips')).toHaveTextContent('Example Bank ••1111');
    expect(screen.getByTestId('category-ring')).toBeInTheDocument();

    // One mark per day, with the previous period beside it, in the chart's table for screen readers.
    expect(screen.queryByTestId('daily-chart')).not.toBeInTheDocument();
    const chart = await showDayByDay();
    const table = within(chart).getByRole('table', { name: 'Spending by day' });
    expect(table.querySelectorAll('tbody tr')).toHaveLength(14);
    expect(table.querySelector('[data-row="2026-12-10"]')).toHaveTextContent('Dec 10, 2026$84.20$0.002 purchases');
    // Until a bar is pointed at, the read-out carries the whole range.
    const readout = within(chart).getByTestId('chart-readout');
    expect(readout).toHaveTextContent('Dec 1 – Dec 14, 2026');
    expect(readout).toHaveTextContent('December$162.19');
    expect(readout).toHaveTextContent('November$67.99');
    expect(readout).toHaveTextContent('$94.20 more');
    expect(readout).toHaveTextContent('5 purchases');
  });

  it('updates the chart read-out as the pointer moves over the days', async () => {
    renderPage();
    // The running total leads; it has the same read-out as the bars.
    const running = within(await screen.findByTestId('running-total')).getByTestId('chart-readout');
    act(() => chartMock.moveCrosshair('2026-12-03'));
    expect(running).toHaveTextContent('By Dec 3');
    expect(running).toHaveTextContent('November$50.00');
    act(() => chartMock.moveCrosshair(undefined));
    expect(running).toHaveTextContent('Running total');

    const chart = await showDayByDay();
    expect(screen.queryByTestId('running-total')).not.toBeInTheDocument();
    const readout = within(chart).getByTestId('chart-readout');

    act(() => chartMock.moveCrosshair('2026-12-10'));
    expect(readout).toHaveTextContent('Dec 10, 2026');
    expect(readout).toHaveTextContent('December$84.20');
    expect(readout).toHaveTextContent('November$0.00');
    expect(readout).toHaveTextContent('$84.20 more');
    expect(readout).toHaveTextContent('2 purchases');

    act(() => chartMock.moveCrosshair('2026-12-03'));
    expect(readout).toHaveTextContent('Dec 3, 2026');
    expect(readout).toHaveTextContent('$50.00 less');
    expect(readout).toHaveTextContent('0 purchases');

    act(() => chartMock.moveCrosshair(undefined));
    expect(readout).toHaveTextContent('Dec 1 – Dec 14, 2026');
  });

  it('hides a series marked "Not a subscription" from the list, its totals and the insights, and brings it back', async () => {
    renderPage();
    expect(await screen.findByTestId('worth-a-look')).toHaveTextContent('Example Cloud Storage');
    expect(screen.getByTestId('coming-up')).toHaveTextContent('Example Cloud Storage');
    await openTab(/Recurring · 2/);
    fireEvent.click(await screen.findByRole('button', { name: 'Review Example Cloud Storage' }));
    expect(screen.getByTestId('recurring-yearly')).toHaveTextContent('$315');

    fireEvent.click(screen.getByRole('button', { name: 'Not a subscription: hide Example Cloud Storage' }));
    await waitFor(() => expect(updatePreference).toHaveBeenCalledWith('dismiss', `not_subscription:${CLOUD_ID}`));
    expect(screen.queryByTestId(`series-${CLOUD_ID}`)).not.toBeInTheDocument();
    expect(screen.getByText('1 charge that repeats, found from your purchase history')).toBeInTheDocument();
    expect(screen.getByTestId('recurring-yearly')).toHaveTextContent('$216');
    // Its renewal no longer counts as flagged, is not expected and is not an insight.
    expect(screen.getByTestId('savings-yearly')).toHaveTextContent('$36 / yr');
    expect(screen.getByTestId('upcoming')).toHaveTextContent('Nothing expected.');
    const hidden = screen.getByTestId('hidden-series');
    expect(hidden).toHaveTextContent('1 hidden as not a subscription');
    await openTab(/Activity/);
    expect(screen.getByTestId('worth-a-look')).not.toHaveTextContent('Example Cloud Storage');
    expect(screen.getByTestId('coming-up')).toHaveTextContent('No recurring charge is expected.');
    await openTab(/Recurring · 1/);

    fireEvent.click(within(screen.getByTestId('hidden-series')).getByRole('button', { name: 'Show Example Cloud Storage again' }));
    await waitFor(() => expect(updatePreference).toHaveBeenLastCalledWith('restore', `not_subscription:${CLOUD_ID}`));
    expect(await screen.findByTestId(`series-${CLOUD_ID}`)).toBeInTheDocument();
    expect(screen.queryByTestId('hidden-series')).not.toBeInTheDocument();
  });

  it('keeps a series hidden on the next visit (the choice comes back with the preferences)', async () => {
    getPreferences.mockResolvedValue({
      preferences: { dismissed: [`not_subscription:${STREAM_ID}`], muted: [] },
      source: 'server',
    });
    renderPage();
    await openTab(/Recurring/);
    expect(await screen.findByTestId(`series-${CLOUD_ID}`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId(`series-${STREAM_ID}`)).not.toBeInTheDocument());
    expect(screen.getByTestId('hidden-series')).toHaveTextContent('Example Stream');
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
    expect(screen.getByLabelText('Filter by category')).toHaveValue('dining');
    // The category opens above its purchases: its total, its share, and what is inside it.
    const detail = screen.getByTestId('category-detail');
    expect(detail).toHaveTextContent('Dining');
    expect(screen.getByTestId('category-total')).toHaveTextContent('$84');
    expect(detail).toHaveTextContent('52%');
    expect(within(detail).getByRole('group', { name: 'Inside Dining' })).toHaveTextContent('Example Cafe');
    // Month by month is asked for once a category is opened; without the endpoint the bars are left out.
    expect(getSpendingMonthly).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('category-months')).not.toBeInTheDocument();
    expect((await showDayByDay()).querySelector('[data-testid="daily-chart-note"]')).toHaveTextContent('Showing Dining: $84 on 1 day.');

    fireEvent.click(screen.getByRole('button', { name: /Clear category filter/ }));
    expect(screen.getByTestId('purchases-count')).toHaveTextContent('5 purchases');
    expect(screen.queryByTestId('category-detail')).not.toBeInTheDocument();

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
    expect(screen.getByRole('radio', { name: /Recurring/ })).toBeChecked();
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
    fireEvent.click(within(screen.getByTestId('category-row-dining')).getByRole('button'));
    await showDayByDay();
    for (const id of ['month-delta', 'daily-average', 'on-pace', 'left-over', 'category-row-dining', 'category-ring', 'category-detail', 'purchases', 'purchase-chips', 'coming-up', 'daily-chart']) {
      expect(screen.getByTestId(id).textContent, id).not.toMatch(/\$\s?\d/);
    }
    await openTab(/Recurring/);
    expect((await screen.findByTestId('savings-finder')).textContent).not.toMatch(/\$\s?\d/);
    await openTab(/To review/);
    expect((await screen.findByTestId('money-in')).textContent).not.toMatch(/\$\s?\d/);
  });

  it('saves a cancel plan, shows the planned state and undoes it', async () => {
    setCancelPlan.mockResolvedValueOnce({ seriesId: STREAM_ID, plannedCancel: { plannedAt: '2026-12-14T15:00:00.000Z' } });
    renderPage();
    await openTab(/Recurring/);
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
    expect(screen.queryByRole('radio', { name: /Recurring/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('coming-up')).not.toBeInTheDocument();
    expect(screen.queryByTestId('worth-a-look')).not.toBeInTheDocument();
    expect(screen.queryByTestId('recurring-error')).not.toBeInTheDocument();
  });

  it('does not break when the recurring request fails, and offers a retry', async () => {
    getRecurring.mockRejectedValueOnce(new Error('502 Bad Gateway <html>'));
    renderPage();
    expect(await screen.findByTestId('month-total')).toHaveTextContent('$162.19');
    // The failure stays off the everyday view: it is on the Recurring tab, with a retry.
    expect(screen.queryByTestId('recurring-error')).not.toBeInTheDocument();
    await openTab(/Recurring/);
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
    // What is left of the money that came in is on the hero; the deposits themselves are on To review.
    expect(screen.getByTestId('left-over')).toHaveTextContent('$2,838');
    expect(screen.getByTestId('month-total')).toHaveTextContent('$162.19');
    await openTab(/To review/);
    const moneyIn = await screen.findByTestId('money-in');
    expect(moneyIn).toHaveTextContent('$3,000.00');
    expect(moneyIn).toHaveTextContent('none of this is subtracted from spending');
    expect(moneyIn).toHaveTextContent('USD');
  });

  it('uses the dismissed flag id that the duplicate flag carries', () => {
    // Ids go to POST /insights/preferences as they are: letters, digits and _ - . :
    for (const flag of [DUPLICATE_FLAG, PRICE_FLAG, RENEWAL_FLAG]) expect(flag.id).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/);
  });

  it('shows the bank logo by card, on the data sources and on purchase rows, and the initial without one', async () => {
    const bank = TEST_INSTITUTIONS[0];
    if (!bank?.logoUrl) throw new Error('the test catalog needs a bank with a logo');
    const base = makePeriod();
    getInstitutions.mockResolvedValue(TEST_INSTITUTIONS);
    getSpendingSummary.mockResolvedValue(
      makeSummary({ sources: [{ source: 'plaid', institution: bank.name, lastSyncAt: '2026-12-14T14:00:00.000Z', status: 'ok' }] }),
    );
    // As the backend labels a card: the institution and the last four digits.
    getSpendingPeriod.mockResolvedValue(
      makePeriod({
        transactions: base.transactions.map((tx) =>
          tx.cardId === 'ba_1' ? { ...tx, cardLabel: `${bank.name} ••1111` } : { ...tx, cardLabel: 'Unlisted Lender ••2222' },
        ),
      }),
    );
    renderPage();
    const cards = await screen.findByTestId('purchase-chips');
    await waitFor(() => expect(cards.querySelector('[data-logo="image"] img')).toHaveAttribute('src', bank.logoUrl));
    expect(cards.querySelectorAll('[data-logo="image"]')).toHaveLength(1);
    expect(cards.querySelector('[data-logo="initial"]')).toHaveTextContent('U');
    expect(screen.getByRole('list', { name: 'Data sources' }).querySelector('[data-logo="image"] img')).toHaveAttribute('src', bank.logoUrl);
    const rows = screen.getAllByTestId('purchase-card');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((row) => row.querySelector('[data-logo="image"]'))).toBe(true);
    expect(rows.some((row) => row.querySelector('[data-logo="initial"]'))).toBe(true);
  });

  it('keeps the initials when the catalog cannot be loaded', async () => {
    getInstitutions.mockRejectedValue(new Error('offline'));
    renderPage();
    const cards = await screen.findByTestId('purchase-chips');
    expect(cards.querySelectorAll('[data-logo="initial"]').length).toBeGreaterThan(0);
    expect(cards.querySelector('[data-logo="image"]')).toBeNull();
  });

  it('pages a long purchase list', async () => {
    const base = makePeriod();
    const first = base.transactions[0];
    if (!first) throw new Error('the fixture needs a purchase');
    const transactions = Array.from({ length: 45 }, (_, i) => ({ ...first, id: `bt_many_${i}` }));
    getSpendingPeriod.mockResolvedValue(makePeriod({ transactions }));
    renderPage();
    // A long list comes a page at a time, never all at once.
    const purchases = await screen.findByTestId('purchases');
    expect(within(purchases).getAllByTestId('purchase-card')).toHaveLength(25);
    expect(purchases).toHaveTextContent('Showing 1 to 25 of 45');
    fireEvent.click(within(purchases).getByRole('button', { name: /page 2/i }));
    expect(within(purchases).getAllByTestId('purchase-card')).toHaveLength(20);
  });

  it('asks the server again after "Not a subscription" and lists what the server hid', async () => {
    const full = makeRecurring();
    const cloud = full.recurring.find((s) => s.id === CLOUD_ID);
    if (!cloud) throw new Error('the fixture needs the cloud series');
    renderPage();
    await openTab(/Recurring/);
    fireEvent.click(await screen.findByRole('button', { name: 'Review Example Cloud Storage' }));
    const callsBefore = getRecurring.mock.calls.length;
    // The server now leaves the series out and returns it in `hidden`.
    getRecurring.mockResolvedValue(
      makeRecurring({
        recurring: full.recurring.filter((s) => s.id !== CLOUD_ID),
        upcoming: full.upcoming.filter((u) => u.seriesId !== CLOUD_ID),
        flags: full.flags.filter((f) => f.seriesId !== CLOUD_ID),
        hidden: [cloud],
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Not a subscription: hide Example Cloud Storage' }));
    await waitFor(() => expect(getRecurring.mock.calls.length).toBeGreaterThan(callsBefore));
    await waitFor(() => expect(screen.queryByTestId(`series-${CLOUD_ID}`)).not.toBeInTheDocument());
    const hidden = await screen.findByTestId('hidden-series');
    expect(hidden).toHaveTextContent('1 hidden as not a subscription');
    expect(hidden).toHaveTextContent('Example Cloud Storage');

    const callsAfterHide = getRecurring.mock.calls.length;
    getRecurring.mockResolvedValue(full);
    fireEvent.click(within(hidden).getByRole('button', { name: 'Show Example Cloud Storage again' }));
    await waitFor(() => expect(getRecurring.mock.calls.length).toBeGreaterThan(callsAfterHide));
    expect(await screen.findByTestId(`series-${CLOUD_ID}`)).toBeInTheDocument();
    expect(screen.queryByTestId('hidden-series')).not.toBeInTheDocument();
  });
});
