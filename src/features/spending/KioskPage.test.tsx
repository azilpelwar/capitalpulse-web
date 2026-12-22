import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { SpendingSummary } from '@/features/spending/contract';
import { makeSummary } from '@/features/spending/testFixtures';
import { KIOSK_TOKEN_STORAGE_KEY } from '@/features/spending/kioskToken';

const getAuthHeaders = vi.fn();
vi.mock('@/lib/api/auth', () => ({
  getAuthHeaders: (...a: unknown[]) => getAuthHeaders(...a),
  handleApiError: vi.fn(),
}));

import { API_CONFIG } from '@/lib/api/client';
import KioskPage from '@/features/spending/KioskPage';

const fetchMock = vi.fn();

function ok(body: SpendingSummary) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

/** A summary whose timestamps are relative to the real clock. */
function freshSummary(overrides: Partial<SpendingSummary> = {}): SpendingSummary {
  const recent = new Date(Date.now() - 10 * 60_000).toISOString();
  return makeSummary({
    generatedAt: recent,
    sources: [{ source: 'plaid', institution: 'Example Bank', lastSyncAt: recent, status: 'ok' }],
    ...overrides,
  });
}

function setUrl(url: string) {
  window.history.replaceState(null, '', url);
}

/** Pretend the device's OS is in dark mode. */
function stubSystemDark(dark: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: dark && query.includes('dark'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function setVisible() {
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('KioskPage', () => {
  const originalBase = API_CONFIG.BASE_URL;

  beforeEach(() => {
    API_CONFIG.BASE_URL = 'https://api.example.com';
    window.localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    API_CONFIG.BASE_URL = originalBase;
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    setUrl('/');
    document.documentElement.removeAttribute('data-theme');
  });

  it('reads the token from the hash, stores it, hides it and sends it as a header (no Clerk)', async () => {
    setUrl('/kiosk#t=tok_example');
    fetchMock.mockImplementation(async () => ok(freshSummary()));

    render(<KioskPage />);

    expect(await screen.findByTestId('kiosk-today')).toHaveTextContent('$43');
    expect(screen.getByTestId('kiosk-month')).toHaveTextContent('$1,235');
    expect(screen.getByTestId('kiosk-updated')).toHaveTextContent('Updated 10 min ago');
    expect(window.localStorage.getItem(KIOSK_TOKEN_STORAGE_KEY)).toBe('tok_example');
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/kiosk');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/^https:\/\/api\.example\.com\/spending\/widget\?tz=/);
    expect(init.headers).toEqual({ 'X-Widget-Token': 'tok_example' });
    expect(getAuthHeaders).not.toHaveBeenCalled();
  });

  it('shows categories that add up to the month, dated purchases and 30 days, following a dark OS theme', async () => {
    stubSystemDark(true);
    setUrl('/kiosk#t=tok_example');
    fetchMock.mockImplementation(async () => ok(freshSummary()));
    render(<KioskPage />);

    const categories = await screen.findByRole('region', { name: 'Top categories' });
    expect(categories.querySelectorAll('li')).toHaveLength(6);
    expect(screen.getByTestId('category-row-groceries')).toHaveTextContent('Groceries$50041%');
    expect(screen.getAllByTestId('daily-bar')).toHaveLength(30);
    const purchases = screen.getByRole('list', { name: 'Last purchases' });
    expect(purchases.querySelectorAll('li')).toHaveLength(6);
    expect(purchases).toHaveTextContent('Example GrocerToday · Groceries · Pending');
    expect(purchases).toHaveTextContent('Demo TransitYesterday · Transport');
    expect(screen.getByTestId('kiosk-root')).toHaveAttribute('data-theme', 'dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('never shows card names or digits, even if the feed has them', async () => {
    setUrl('/kiosk#t=tok_example');
    fetchMock.mockImplementation(async () => ok(freshSummary()));
    render(<KioskPage />);
    await screen.findByTestId('kiosk-today');
    expect(screen.getByTestId('kiosk-root')).not.toHaveTextContent(/0000|1111|Example Visa/);
  });

  it('says "so far" once and compares with the periods before', async () => {
    setUrl('/kiosk#t=tok_example');
    const base = freshSummary();
    fetchMock.mockImplementation(async () => ok({ ...base, month: { ...base.month, label: 'December 2026 so far' } }));
    render(<KioskPage />);
    expect(await screen.findByText('December 2026 so far')).toBeInTheDocument();
    expect(screen.getByText(/than this time last month/)).toHaveTextContent('$235 more');
    expect(screen.getByText(/Plus \$45 USD, not/)).toBeInTheDocument();
  });

  it('pins the theme with ?theme= even when the OS is dark', async () => {
    stubSystemDark(true);
    setUrl('/kiosk?theme=light#t=tok_example');
    fetchMock.mockImplementation(async () => ok(freshSummary()));
    render(<KioskPage />);
    await screen.findByTestId('kiosk-today');
    expect(screen.getByTestId('kiosk-root')).toHaveAttribute('data-theme', 'light');
  });

  it('keeps working after a reload without the hash', async () => {
    window.localStorage.setItem(KIOSK_TOKEN_STORAGE_KEY, 'tok_stored');
    setUrl('/kiosk');
    fetchMock.mockImplementation(async () => ok(freshSummary()));
    render(<KioskPage />);
    await screen.findByTestId('kiosk-today');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toEqual({ 'X-Widget-Token': 'tok_stored' });
  });

  it('shows a stale banner when the newest card sync is older than 6 hours', async () => {
    setUrl('/kiosk#t=tok_example');
    const old = new Date(Date.now() - 7 * 3_600_000).toISOString();
    fetchMock.mockImplementation(async () =>
      ok(
        freshSummary({
          sources: [
            { source: 'plaid', institution: 'Example Bank', lastSyncAt: old, status: 'login_required' },
            { source: 'plaid', institution: 'Sample Card Co', lastSyncAt: null, status: 'ok' },
          ],
        }),
      ),
    );
    render(<KioskPage />);
    const banner = await screen.findByTestId('kiosk-stale');
    expect(banner).toHaveTextContent('Card data last updated 7 h ago');
    expect(banner).toHaveTextContent(/needs reconnecting/);
  });

  it('does not show the stale banner for fresh data', async () => {
    setUrl('/kiosk#t=tok_example');
    fetchMock.mockImplementation(async () => ok(freshSummary()));
    render(<KioskPage />);
    await screen.findByTestId('kiosk-today');
    expect(screen.queryByTestId('kiosk-stale')).not.toBeInTheDocument();
  });

  it('refetches when the tab becomes visible and keeps the last data on error', async () => {
    setUrl('/kiosk#t=tok_example');
    fetchMock.mockImplementationOnce(async () => ok(freshSummary()));
    fetchMock.mockImplementationOnce(async () => new Response('oops', { status: 500, statusText: 'Server Error' }));
    render(<KioskPage />);
    await screen.findByTestId('kiosk-today');

    act(() => setVisible());

    expect(await screen.findByTestId('kiosk-error')).toHaveTextContent("CapitalPulse has a problem. Showing data from 10 min ago.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('kiosk-today')).toHaveTextContent('$43');
    expect(screen.queryByText(/oops/)).not.toBeInTheDocument();
  });

  it('refreshes every 5 minutes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      setUrl('/kiosk#t=tok_example');
      fetchMock.mockImplementation(async () => ok(freshSummary()));
      render(<KioskPage />);
      await screen.findByTestId('kiosk-today');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
      });
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    } finally {
      vi.useRealTimers();
    }
  });

  it('explains a revoked link when there is no data yet', async () => {
    setUrl('/kiosk#t=tok_revoked');
    fetchMock.mockImplementation(async () => new Response('{}', { status: 401 }));
    render(<KioskPage />);
    expect(await screen.findByText('This display link no longer works')).toBeInTheDocument();
  });

  it.each([
    [404, 'Display links are switched off'],
    [500, 'CapitalPulse has a problem'],
    [429, 'CapitalPulse has a problem'],
  ])('does not blame the Wi-Fi when the server answers %i', async (status, title) => {
    setUrl('/kiosk#t=tok_example');
    fetchMock.mockImplementation(async () => new Response('{}', { status }));
    render(<KioskPage />);
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByText(/Check this device's Wi-Fi/)).not.toBeInTheDocument();
  });

  it('points at the Wi-Fi only when there was no answer at all', async () => {
    setUrl('/kiosk#t=tok_example');
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<KioskPage />);
    expect(await screen.findByText("Can't reach CapitalPulse")).toBeInTheDocument();
    expect(screen.getByText(/Check this device's Wi-Fi/)).toBeInTheDocument();
  });

  it('asks for a link when there is no token', () => {
    setUrl('/kiosk');
    render(<KioskPage />);
    expect(screen.getByText('No display link')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('renders the compact card with today, month, top categories and last purchases', async () => {
    setUrl('/kiosk?compact=1#t=tok_example');
    fetchMock.mockImplementation(async () => ok(freshSummary()));
    render(<KioskPage />);
    const card = await screen.findByTestId('kiosk-compact');
    expect(card).toHaveTextContent('Today');
    expect(card).toHaveTextContent('December 2026');
    expect(card.querySelectorAll('li')).toHaveLength(5 + 3);
    expect(window.location.search).toBe('?compact=1');
  });

  it('requests a screen wake lock when supported and re-acquires it on visibility', async () => {
    const release = vi.fn().mockResolvedValue(undefined);
    const request = vi.fn().mockImplementation(async () => ({ released: false, release }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    try {
      setUrl('/kiosk#t=tok_example');
      fetchMock.mockImplementation(async () => ok(freshSummary()));
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      const { unmount } = render(<KioskPage />);
      await waitFor(() => expect(request).toHaveBeenCalledWith('screen'));
      unmount();
      await waitFor(() => expect(release).toHaveBeenCalled());
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock');
    }
  });
});
