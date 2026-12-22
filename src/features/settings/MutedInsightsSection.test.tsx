import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const get = vi.fn();
const update = vi.fn();
vi.mock('@/services/insightPreferences', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/insightPreferences')>();
  return {
    ...actual,
    insightPreferencesService: {
      get: (...a: unknown[]) => get(...a),
      update: (...a: unknown[]) => update(...a),
    },
  };
});

import { MutedInsightsSection } from '@/features/settings/MutedInsightsSection';
import {
  humanizeInsightKind,
  insightKindHint,
  insightKindLabel,
} from '@/features/settings/insightKindLabels';
import { resetInsightPreferencesStore } from '@/hooks/useInsightPreferences';

const server = (dismissed: string[], muted: string[]) => ({ preferences: { dismissed, muted }, source: 'server' });

describe('insight kind labels', () => {
  it('names the kinds it knows', () => {
    expect(insightKindLabel('price_increase')).toBe('Price increases');
    expect(insightKindHint('price_increase')).toMatch(/went up/);
  });

  it('reads a kind it has never seen from the key itself', () => {
    expect(insightKindLabel('late_payment_fee')).toBe('Late payment fee');
    expect(insightKindLabel('etf_overlap')).toBe('ETF overlap');
    expect(insightKindLabel('unusualMerchantSpike')).toBe('Unusual merchant spike');
    expect(insightKindLabel('spending.cash-withdrawal')).toBe('Spending cash withdrawal');
    expect(insightKindHint('late_payment_fee')).toBeNull();
    expect(humanizeInsightKind('___')).toBe('Other insights');
  });
});

describe('MutedInsightsSection', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetInsightPreferencesStore();
  });
  afterEach(() => {
    get.mockReset();
    update.mockReset();
  });

  it('says so when nothing is muted, with no restore button', async () => {
    get.mockResolvedValue(server([], []));
    render(<MutedInsightsSection />);
    expect(await screen.findByTestId('muted-insights-empty')).toHaveTextContent(/nothing is muted/i);
    expect(screen.queryByRole('button', { name: /restore dismissed/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('lists muted kinds by name, known and unknown, and turns one back on', async () => {
    get.mockResolvedValue(server([], ['price_increase', 'late_payment_fee']));
    update.mockResolvedValue(server([], ['late_payment_fee']));
    render(<MutedInsightsSection />);

    const list = await screen.findByRole('list', { name: 'Muted insight kinds' });
    expect(within(list).getByText('Price increases')).toBeInTheDocument();
    expect(within(list).getByText('Late payment fee')).toBeInTheDocument();
    expect(within(list).queryByText('price_increase')).not.toBeInTheDocument();

    userEvent.click(within(list).getByRole('button', { name: 'Show Price increases again' }));
    expect(update).toHaveBeenCalledWith('unmute', 'price_increase');
    await waitFor(() => expect(screen.queryByText('Price increases')).not.toBeInTheDocument());
    expect(screen.getByText('Late payment fee')).toBeInTheDocument();
  });

  it('puts the kind back and says so when the save fails', async () => {
    get.mockResolvedValue(server([], ['price_increase']));
    update.mockRejectedValue(new Error('boom'));
    render(<MutedInsightsSection />);
    userEvent.click(await screen.findByRole('button', { name: 'Show Price increases again' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't save that change/i);
    expect(screen.getByText('Price increases')).toBeInTheDocument();
  });

  it('restores every dismissed insight and reports the count', async () => {
    get.mockResolvedValue(server(['a', 'b'], []));
    update
      .mockResolvedValueOnce(server(['b'], []))
      .mockResolvedValueOnce(server([], []));
    render(<MutedInsightsSection />);

    userEvent.click(await screen.findByRole('button', { name: 'Restore dismissed insights' }));
    expect(await screen.findByText('Restored 2 insights.')).toBeInTheDocument();
    expect(update).toHaveBeenCalledWith('restore', 'a');
    expect(update).toHaveBeenCalledWith('restore', 'b');
    expect(screen.queryByRole('button', { name: 'Restore dismissed insights' })).not.toBeInTheDocument();
  });

  it('still works from this browser when the endpoint is not deployed', async () => {
    // The service answers from localStorage on a 404; the section just shows what it gets.
    get.mockResolvedValue({ preferences: { dismissed: [], muted: ['fx_fee'] }, source: 'local' });
    render(<MutedInsightsSection />);
    expect(await screen.findByText('Foreign transaction fees')).toBeInTheDocument();
  });

  it('shows the empty state, not a crash, when loading fails outright', async () => {
    get.mockRejectedValue(new Error('500'));
    render(<MutedInsightsSection />);
    expect(await screen.findByTestId('muted-insights-empty')).toBeInTheDocument();
  });
});
