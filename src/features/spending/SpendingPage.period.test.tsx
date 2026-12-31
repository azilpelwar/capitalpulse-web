import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
import { makeTransactions } from '@/features/spending/transactionTestFixtures';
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

const listTransactions = vi.fn();
const getAttention = vi.fn();
const setCountsAs = vi.fn();
vi.mock('@/services/spendingTransactions', () => ({
  spendingTransactionsService: {
    listTransactions: (...a: unknown[]) => listTransactions(...a),
    getAttention: (...a: unknown[]) => getAttention(...a),
    setCountsAs: (...a: unknown[]) => setCountsAs(...a),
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

/** The page's own tabs: Overview, Transactions, Recurring. */
async function openTab(name: RegExp) {
  fireEvent.click(await screen.findByRole('radio', { name }));
}

/** The trend card shows the days by itself when there are no monthly totals. */
async function showDayByDay() {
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
    listTransactions.mockResolvedValue(makeTransactions());
    getAttention.mockResolvedValue({ currency: 'CAD', total: 0, items: [] });
    window.localStorage.clear();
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
    expect(screen.getByTestId('month-delta')).toHaveTextContent('$94 more than Nov 1 – Nov 14');
    expect(screen.getByTestId('income-total')).toHaveTextContent('$3,000.00');
    expect(screen.getByTestId('left-over')).toHaveTextContent('$2,837.81');
    // Freshness stays.
    expect(screen.getByRole('list', { name: 'Data sources' })).toHaveTextContent('Example Bank (Plaid)');

    expect(getSpendingPeriod.mock.calls[0]?.[0]).toEqual({ preset: 'this_month' });
    expect(typeof getSpendingPeriod.mock.calls[0]?.[1]).toBe('string');
  });

  it('shows categories with their change and the daily chart with the comparison', async () => {
    renderPage();
    const dining = await screen.findByTestId('category-row-dining');
    expect(dining).toHaveTextContent('Dining');
    expect(dining).toHaveTextContent('nothing in November');
    expect(screen.getByTestId('category-row-groceries')).toHaveTextContent('$10 more than November');
    expect(screen.getByTestId('category-row-subscriptions')).toHaveTextContent('same as November');
    expect(screen.getByTestId('category-ring')).toBeInTheDocument();

    // One mark per day, with the previous period beside it, in the chart's table for screen readers.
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
    await openTab(/Overview/);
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
    fireEvent.click(screen.getByTitle('Pick other dates'));
    fireEvent.click(screen.getByRole('button', { name: 'Last month' }));
    expect(await screen.findByText('Spent in November')).toBeInTheDocument();
    expect(getSpendingPeriod).toHaveBeenLastCalledWith({ preset: 'last_month' }, expect.any(String), expect.anything(), []);
    expect(screen.getByTestId('month-total')).toHaveTextContent('$900.00');
    // A previous period the history only partly covers is not shown as a rise.
    expect(screen.getByTestId('month-delta')).toHaveTextContent('no fair comparison yet');
  });

  it('shows insight cards from the flags; the action filters the list to those charges', async () => {
    renderPage();
    const section = await screen.findByTestId('worth-a-look');
    expect(section).toHaveTextContent('Example Cloud Storage renews in 7 days');
    expect(section).toHaveTextContent('Example Cafe: $42.10 charged twice');
    expect(section).toHaveTextContent('Example Stream is now $17.99');
    expect(within(section).getAllByRole('link', { name: 'Ask AI' })[0]).toHaveAttribute('href', expect.stringContaining('/chat?q='));

    fireEvent.click(within(section).getAllByRole('button', { name: 'See the charges' })[0]!);
    await waitFor(() =>
      expect(listTransactions.mock.lastCall?.[0]).toMatchObject({ ids: ['bt_7c1d', 'bt_7c1e'], pageSize: 50 }),
    );
    // Insights look back further than the period on screen: no dates are asked for.
    expect(listTransactions.mock.lastCall?.[0]).not.toHaveProperty('from');
    expect(screen.getByTestId('transactions-note')).toHaveTextContent('Example Cafe, possible double charge');

    // A series insight opens that series' review instead.
    await openTab(/Overview/);
    fireEvent.click(within(screen.getByTestId('worth-a-look')).getAllByRole('button', { name: 'See the charges' })[1]!);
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
    await showDayByDay();
    for (const id of ['month-delta', 'income-total', 'left-over', 'category-row-dining', 'category-ring', 'latest', 'coming-up', 'daily-chart']) {
      expect(screen.getByTestId(id).textContent, id).not.toMatch(/\$\s?\d/);
    }
    await openTab(/Recurring/);
    expect((await screen.findByTestId('savings-finder')).textContent).not.toMatch(/\$\s?\d/);
    await openTab(/Transactions/);
    expect((await screen.findByTestId('transactions')).textContent).not.toMatch(/\$\s?\d/);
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
    listTransactions.mockRejectedValue(notFound());
    getAttention.mockRejectedValue(notFound());
    renderPage();
    expect(await screen.findByTestId('month-total')).toHaveTextContent('$1,234.56');
    expect(screen.getByText('December 2026 so far')).toBeInTheDocument();
    expect(screen.getByTestId('month-delta')).toHaveTextContent('$235 more than this point last month');
    expect(screen.queryByTestId('period-picker')).not.toBeInTheDocument();
    expect(screen.queryByTestId('savings-finder')).not.toBeInTheDocument();
    expect(screen.queryByTestId('worth-a-look')).not.toBeInTheDocument();
    expect(screen.queryByTestId('recurring-error')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the period view when only the recurring endpoint is missing', async () => {
    getRecurring.mockRejectedValue(notFound());
    renderPage();
    expect(await screen.findByTestId('month-total')).toHaveTextContent('$162.19');
    expect(screen.getByTestId('period-picker')).toBeInTheDocument();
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
    expect(screen.getByTestId('period-picker')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]!);
    await waitFor(() => expect(screen.getByTestId('month-total')).toHaveTextContent('$162.19'));
  });

  it('uses the dismissed flag id that the duplicate flag carries', () => {
    // Ids go to POST /insights/preferences as they are: letters, digits and _ - . :
    for (const flag of [DUPLICATE_FLAG, PRICE_FLAG, RENEWAL_FLAG]) expect(flag.id).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/);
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
