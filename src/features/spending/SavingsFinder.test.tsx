import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { setAmountsHidden } from '@/design/amountVisibility';
import { CLOUD_ID, STREAM_ID, makeRecurring, makeSeries } from '@/features/spending/periodTestFixtures';
import type { RecurringResponse, RecurringSeries } from '@/features/spending/periodContract';
import { SavingsFinder } from '@/features/spending/SavingsFinder';

function Harness({
  data = makeRecurring(),
  onCancelPlan = vi.fn().mockResolvedValue(undefined),
  onShowMerchant = vi.fn(),
}: {
  data?: RecurringResponse;
  onCancelPlan?: (series: RecurringSeries, planned: boolean) => Promise<void>;
  onShowMerchant?: (series: RecurringSeries) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <SavingsFinder
      data={data}
      openSeriesId={open}
      onToggleSeries={setOpen}
      onCancelPlan={onCancelPlan}
      onShowMerchant={onShowMerchant}
    />
  );
}

describe('SavingsFinder', () => {
  afterEach(() => setAmountsHidden(false));

  it('shows each series with its monthly and yearly cost, flags, totals and what is due', () => {
    render(<Harness />);
    expect(screen.getByText('2 charges that repeat, found from your purchase history')).toBeInTheDocument();
    expect(screen.getByTestId('recurring-monthly')).toHaveTextContent('$26');
    expect(screen.getByTestId('recurring-yearly')).toHaveTextContent('$315');
    expect(screen.getByTestId('savings-yearly')).toHaveTextContent('$135 / yr');

    const stream = screen.getByTestId(`series-${STREAM_ID}`);
    expect(stream).toHaveTextContent('Example Stream');
    expect(stream).toHaveTextContent('Monthly · next Jan 12');
    expect(stream).toHaveTextContent('$215.88');
    expect(stream).toHaveTextContent('Price up $3.00 since Nov 12');
    expect(screen.getByTestId(`series-${CLOUD_ID}`)).toHaveTextContent('Renews in 7 days');

    const summary = screen.getByTestId('savings-summary');
    expect(summary).toHaveTextContent('Skip the Example Cloud Storage renewal');
    expect(summary).toHaveTextContent('Example Stream price increase');
    expect(summary).toHaveTextContent('Example Cafe, possible double charge');

    const upcoming = screen.getByTestId('upcoming');
    expect(upcoming).toHaveTextContent('Charging in the next 14 days · $99.00');
    expect(within(upcoming).getByRole('list')).toHaveTextContent('Example Cloud Storage');
    // Not in the contract: no reminders, no "overlapping services".
    expect(screen.queryByText(/Remind me/)).not.toBeInTheDocument();
  });

  it('expands a review with the recent charges and links to the purchases', () => {
    const onShowMerchant = vi.fn();
    render(<Harness onShowMerchant={onShowMerchant} />);
    expect(screen.queryByTestId('series-review')).not.toBeInTheDocument();

    const review = screen.getByRole('button', { name: 'Review Example Stream' });
    expect(review).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(review);
    const panel = screen.getByTestId('series-review');
    expect(panel).toHaveTextContent('Fixed price, now $17.99. 5 charges since Aug 12 on Example Bank ••1111.');
    const charges = within(panel).getByRole('list', { name: 'Recent Example Stream charges' });
    expect(within(charges).getAllByRole('listitem')).toHaveLength(3);
    // The charge where the price went up shows the step.
    expect(charges).toHaveTextContent('+$3.00');

    fireEvent.click(within(panel).getByRole('button', { name: 'Show Example Stream in purchases' }));
    expect(onShowMerchant).toHaveBeenCalledWith(expect.objectContaining({ id: STREAM_ID }));

    fireEvent.click(screen.getByRole('button', { name: 'Close Example Stream' }));
    expect(screen.queryByTestId('series-review')).not.toBeInTheDocument();
  });

  it('plans to cancel through the callback and shows the planned state, which can be undone', async () => {
    const onCancelPlan = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(<Harness onCancelPlan={onCancelPlan} />);
    fireEvent.click(screen.getByRole('button', { name: 'Plan to cancel Example Stream' }));
    await waitFor(() => expect(onCancelPlan).toHaveBeenCalledWith(expect.objectContaining({ id: STREAM_ID }), true));

    const planned = makeRecurring({
      recurring: [makeSeries({ plannedCancel: { plannedAt: '2026-12-14T15:00:00.000Z' } })],
      savings: { currency: 'CAD', yearly: 36, oneOff: 0, plannedCancelYearly: 215.88, flaggedSeries: 1, otherCurrencies: [] },
    });
    rerender(<Harness data={planned} onCancelPlan={onCancelPlan} />);
    expect(screen.getByTestId(`series-${STREAM_ID}`)).toHaveTextContent('Planning to cancel');
    expect(screen.getByTestId('planned-cancel-total')).toHaveTextContent('$216 a year');

    const undo = screen.getByRole('button', { name: 'Undo cancel plan Example Stream' });
    expect(undo).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(undo);
    await waitFor(() => expect(onCancelPlan).toHaveBeenLastCalledWith(expect.objectContaining({ id: STREAM_ID }), false));
  });

  it('says so when the cancel plan cannot be saved', async () => {
    const onCancelPlan = vi.fn().mockRejectedValue(new Error('500 <html>'));
    render(<Harness onCancelPlan={onCancelPlan} />);
    fireEvent.click(screen.getByRole('button', { name: 'Plan to cancel Example Stream' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save the cancel plan. Try again.");
    expect(screen.queryByText(/html/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Plan to cancel Example Stream' })).toBeEnabled();
  });

  it('renders lapsed series, unknown cadences and other currencies without special cases', () => {
    render(
      <Harness
        data={makeRecurring({
          recurring: [
            makeSeries({ id: 'rec_a', merchant: 'Example Gym', cadence: 'every_two_weeks', status: 'lapsed', plannedCancel: { plannedAt: '2026-11-01T00:00:00.000Z' } }),
            makeSeries({ id: 'rec_b', merchant: 'Example Host', currency: 'USD', yearlyCost: 120, monthlyEquivalent: 10 }),
          ],
          flags: [],
          upcoming: [],
          savings: { currency: 'CAD', yearly: 0, oneOff: 0, plannedCancelYearly: 0, flaggedSeries: 0, otherCurrencies: [{ currency: 'USD', yearly: 12, oneOff: 0, plannedCancelYearly: 0 }] },
        })}
      />,
    );
    const gym = screen.getByTestId('series-rec_a');
    expect(gym).toHaveTextContent('Every two weeks · last charged Dec 12');
    expect(gym).toHaveTextContent('Stopped charging');
    expect(screen.getByTestId('series-rec_b')).toHaveTextContent('USD');
    // The header totals are in the main currency only: neither row counts (one lapsed, one in USD).
    expect(screen.getByTestId('recurring-yearly')).toHaveTextContent('$0');
    expect(screen.getByTestId('upcoming')).toHaveTextContent('Nothing expected.');
    expect(screen.getByTestId('savings-summary')).toHaveTextContent('Nothing flagged right now');
  });

  it('has an empty state', () => {
    render(<Harness data={makeRecurring({ recurring: [], flags: [], upcoming: [] })} />);
    expect(screen.getByText(/No repeating charges found yet/)).toBeInTheDocument();
  });

  it('masks every amount when "hide amounts" is on', () => {
    setAmountsHidden(true);
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Review Example Stream' }));
    const section = screen.getByTestId('savings-finder');
    expect(section).toHaveTextContent('••••');
    expect(section.textContent).not.toMatch(/\$\s?\d/);
    expect(section.textContent).not.toMatch(/\d+\.\d\d/);
  });
});
