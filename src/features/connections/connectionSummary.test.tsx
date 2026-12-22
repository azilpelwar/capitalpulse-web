import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ConnectionLogoProvider,
  ConnectionSummaryProvider,
  ConnectionSummaryStrip,
} from '@/features/connections/ConnectionSummaryStrip';
import { ConnectionRow, ConnectionSkeletonRow, ConnectionTable } from '@/features/connections/ConnectionTable';
import {
  formatSyncedAgo,
  logoKey,
  summarizeConnections,
  type ConnectionRowSummary,
} from '@/features/connections/connectionSummary';

const NOW = Date.parse('2026-06-10T12:00:00Z');
const row = (over: Partial<ConnectionRowSummary>): ConnectionRowSummary => ({
  name: 'Bank',
  bucket: 'spending',
  status: 'connected',
  ...over,
});

describe('summarizeConnections', () => {
  it('is all zeroes for no rows', () => {
    expect(summarizeConnections([])).toMatchObject({ total: 0, connected: 0, accounts: null, lastSync: null, attention: [] });
  });

  it('counts connected, accounts per section, newest sync and rows needing attention', () => {
    const summary = summarizeConnections([
      row({ name: 'Broker A', bucket: 'investments', accountCount: 3, lastSyncedAt: '2026-06-10T10:00:00Z' }),
      row({ name: 'Card B', accountCount: 2, lastSyncedAt: '2026-06-10T11:30:00Z' }),
      row({ name: 'Mail C', status: 'attention', statusLabel: 'Reconnect needed' }),
      row({ name: 'Old D', status: 'not-connected', accountCount: 9, lastSyncedAt: '2026-06-10T11:59:00Z' }),
      row({ name: 'New E', bucket: 'investments', status: 'connecting', lastSyncedAt: 'not a date' }),
    ]);
    expect(summary.total).toBe(5);
    expect(summary.connected).toBe(4);
    expect(summary.connectedByBucket).toEqual({ investments: 2, spending: 2 });
    // The disconnected row's accounts and sync time are not counted.
    expect(summary.accounts).toBe(5);
    expect(summary.accountsByBucket).toEqual({ investments: 3, spending: 2 });
    expect(summary.lastSync).toEqual({ at: '2026-06-10T11:30:00Z', name: 'Card B' });
    expect(summary.attention).toEqual([{ name: 'Mail C', label: 'Reconnect needed' }]);
  });

  it('leaves accounts unknown when no source reports them', () => {
    expect(summarizeConnections([row({})]).accounts).toBeNull();
  });
});

describe('formatSyncedAgo', () => {
  it('goes from minutes to hours to a date', () => {
    expect(formatSyncedAgo('2026-06-10T11:59:50Z', NOW)).toBe('Just now');
    expect(formatSyncedAgo('2026-06-10T11:20:00Z', NOW)).toBe('40 min ago');
    expect(formatSyncedAgo('2026-06-10T09:00:00Z', NOW)).toBe('3 h ago');
    expect(formatSyncedAgo('2026-06-09T06:00:00Z', NOW)).toBe('Yesterday');
    expect(formatSyncedAgo('2026-05-01T06:00:00Z', NOW)).toMatch(/May/);
    expect(formatSyncedAgo('nonsense', NOW)).toBe('–');
  });
});

describe('logoKey', () => {
  it('ignores case and punctuation', () => {
    expect(logoKey('  Some-Bank, Inc. ')).toBe(logoKey('some bank inc'));
  });
});

function Page({ children }: { children: React.ReactNode }) {
  return (
    <ConnectionLogoProvider entries={[{ name: 'Example Broker', logoUrl: 'https://logo.test/example.png' }]}>
      <ConnectionSummaryProvider>
        <ConnectionSummaryStrip />
        {children}
      </ConnectionSummaryProvider>
    </ConnectionLogoProvider>
  );
}

describe('ConnectionSummaryStrip with rows', () => {
  it('adds up the rows on the page, whichever source renders them', () => {
    const recent = new Date(Date.now() - 5 * 60_000).toISOString();
    render(
      <Page>
        <ConnectionTable label="Investments" bucket="investments">
          <ConnectionRow name="Example Broker" via="Plaid" status="connected" accountCount={2} lastSyncedAt={recent}>
            details
          </ConnectionRow>
          <ConnectionRow name="Never Set Up" via="Email" status="not-connected" countInSummary={false}>
            details
          </ConnectionRow>
        </ConnectionTable>
        <ConnectionTable label="Spending" bucket="spending">
          <ConnectionRow name="Card" via="Plaid" status="attention" statusLabel="Reconnect needed" accountCount={1}>
            details
          </ConnectionRow>
          <ConnectionRow name="Old Bank" via="Plaid" status="not-connected">
            details
          </ConnectionRow>
        </ConnectionTable>
      </Page>,
    );
    const strip = screen.getByTestId('connections-summary');
    expect(strip).toHaveTextContent('2 of 3');
    expect(strip).toHaveTextContent('1 investment, 1 spending');
    expect(strip).toHaveTextContent('2 investment, 1 bank and card');
    expect(strip).toHaveTextContent('5 min ago');
    expect(strip).toHaveTextContent('Example Broker');
    expect(strip).toHaveTextContent('Card: reconnect needed');
  });

  it('shows a loading state while a source is loading, then an empty one', () => {
    const { rerender } = render(
      <Page>
        <ConnectionTable label="Investments" bucket="investments">
          <ConnectionSkeletonRow label="Loading" />
        </ConnectionTable>
      </Page>,
    );
    expect(screen.getByTestId('connections-summary')).toHaveTextContent(/loading your connections summary/i);
    rerender(
      <Page>
        <ConnectionTable label="Investments" bucket="investments">
          {null}
        </ConnectionTable>
      </Page>,
    );
    expect(screen.getByTestId('connections-summary')).toHaveTextContent('Nothing connected yet');
  });
});

describe('ConnectionRow', () => {
  const table = (node: React.ReactNode) =>
    render(
      <Page>
        <ConnectionTable label="Spending" bucket="spending">
          {node}
        </ConnectionTable>
      </Page>,
    );

  it('uses the catalog logo for a matching name and a neutral fallback otherwise', () => {
    table(
      <>
        <ConnectionRow name="example broker" via="Plaid" status="connected">
          a
        </ConnectionRow>
        <ConnectionRow name="Unknown Credit Union" via="Plaid" status="connected">
          b
        </ConnectionRow>
      </>,
    );
    const images = Array.from(document.querySelectorAll('img')).map((img) => img.getAttribute('src'));
    expect(images).toEqual(['https://logo.test/example.png']);
  });

  it('runs the inline action without opening the row', () => {
    const onClick = vi.fn();
    table(
      <ConnectionRow
        name="Card"
        via="Plaid"
        status="attention"
        statusLabel="Reconnect needed"
        action={{ label: 'Reconnect', onClick }}
      >
        the details
      </ConnectionRow>,
    );
    userEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Card' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('the details')).not.toBeInTheDocument();
  });

  it('opens the row when the action has no handler of its own', () => {
    table(
      <ConnectionRow name="Card" via="Plaid" status="attention" action={{ label: 'Reconnect' }}>
        the details
      </ConnectionRow>,
    );
    userEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
    expect(screen.getByText('the details')).toBeInTheDocument();
  });

  it('shows the status as a dot and a label', () => {
    table(
      <ConnectionRow name="Card" via="Plaid" status="connected">
        x
      </ConnectionRow>,
    );
    const rowEl = screen.getByRole('button', { name: 'Card' }).closest('tr')!;
    expect(within(rowEl).getByText('Connected')).toBeInTheDocument();
  });
});
