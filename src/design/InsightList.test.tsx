import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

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

import { InsightList, InsightListView } from '@/design/InsightList';
import { visibleInsights, type Insight } from '@/design/insights';
import { resetInsightPreferencesStore } from '@/hooks/useInsightPreferences';

const INSIGHTS: Insight[] = [
  { id: 'fx-2026-12', kind: 'fx-exposure', title: 'Half your money moves with one currency', sentence: 'One.' },
  { id: 'conc-2026-12', kind: 'concentration', title: 'Top 5 holdings are 41% of the total', sentence: 'Two.' },
  { id: 'conc-single', kind: 'concentration', title: 'One holding is 11% of the total', sentence: 'Three.' },
];

describe('visibleInsights', () => {
  it('hides dismissed ids and muted kinds', () => {
    const shown = visibleInsights(INSIGHTS, { dismissed: ['fx-2026-12'], muted: [] });
    expect(shown.map((i) => i.id)).toEqual(['conc-2026-12', 'conc-single']);
    expect(visibleInsights(INSIGHTS, { dismissed: [], muted: ['concentration'] }).map((i) => i.id)).toEqual([
      'fx-2026-12',
    ]);
  });
});

describe('InsightListView', () => {
  it('renders the empty slot when everything is hidden', () => {
    render(
      <MemoryRouter>
        <InsightListView
          insights={INSIGHTS}
          dismissed={['fx-2026-12']}
          muted={['concentration']}
          onDismiss={() => {}}
          onMute={() => {}}
          empty={<p>All caught up</p>}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('All caught up')).toBeInTheDocument();
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('caps the number of cards', () => {
    render(
      <MemoryRouter>
        <InsightListView insights={INSIGHTS} dismissed={[]} muted={[]} onDismiss={() => {}} onMute={() => {}} max={2} />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });
});

describe('InsightList', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetInsightPreferencesStore();
    get.mockResolvedValue({ preferences: { dismissed: [], muted: [] }, source: 'server' });
    update.mockImplementation(async (action: string, key: string) => ({
      preferences: action === 'dismiss' ? { dismissed: [key], muted: [] } : { dismissed: [], muted: [key] },
      source: 'server',
    }));
  });
  afterEach(() => {
    get.mockReset();
    update.mockReset();
  });

  const renderList = () =>
    render(
      <MemoryRouter>
        <InsightList insights={INSIGHTS} />
      </MemoryRouter>,
    );

  it('removes a card when it is dismissed and saves the insight id', async () => {
    renderList();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss' })[0] as HTMLElement);
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2));
    expect(update).toHaveBeenCalledWith('dismiss', 'fx-2026-12');
    expect(screen.queryByText('Half your money moves with one currency')).toBeNull();
  });

  it('removes every card of a kind when it is muted and saves the rule kind', async () => {
    renderList();
    fireEvent.click(screen.getAllByRole('button', { name: 'More options' })[1] as HTMLElement);
    fireEvent.click(screen.getByRole('menuitem', { name: "Don't show this kind again" }));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1));
    expect(update).toHaveBeenCalledWith('mute', 'concentration');
  });

  it('hides what the server already has dismissed or muted', async () => {
    get.mockResolvedValue({ preferences: { dismissed: ['fx-2026-12'], muted: ['concentration'] }, source: 'server' });
    renderList();
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
  });

  it('brings the card back when the save fails', async () => {
    update.mockRejectedValue(new Error('Server said no'));
    renderList();
    fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss' })[0] as HTMLElement);
    await waitFor(() => expect(update).toHaveBeenCalled());
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
  });
});
