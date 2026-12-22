import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext, type AuthContextValue } from '@/contexts/useAuth';
import LandingPage from '@/features/marketing/LandingPage';
import { CONNECTS_TO_MAX } from '@/features/marketing/publicUi';
import {
  TRADEMARK_NOTE,
  connectsTo,
  faqs,
  features,
  roadmap,
} from '@/features/marketing/landingContent';

const { getPublicInstitutions } = vi.hoisted(() => ({ getPublicInstitutions: vi.fn() }));
vi.mock('@/services/publicInstitutions', () => ({
  getPublicInstitutions,
  cachedPublicInstitutions: () => null,
}));

beforeEach(() => {
  getPublicInstitutions.mockReset();
  getPublicInstitutions.mockRejectedValue(new Error('not deployed'));
});

const SIGNED_OUT: AuthContextValue = { user: null, loading: false, isAuthenticated: false, logout: async () => {} };

function renderPage(onNavigate?: (page: string) => void) {
  return render(
    <AuthContext.Provider value={SIGNED_OUT}>
      <MemoryRouter>
        <LandingPage onNavigate={onNavigate} />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('LandingPage', () => {
  it('does not name data providers anywhere on the homepage', () => {
    const { container } = renderPage();
    for (let index = 0; index < faqs.length; index += 1) {
      // Open every FAQ so its answer is in the page too.
      const question = faqs[index]?.question ?? '';
      screen.getByRole('button', { name: question }).click();
      expect(container.textContent ?? '').not.toMatch(/plaid|kite\b/i);
    }
    expect(JSON.stringify({ faqs, features, roadmap })).not.toMatch(/plaid|kite\b/i);
  });

  it('shows what is live and what is coming soon', () => {
    renderPage();
    const status = (title: string) => {
      const item = screen.getByText(title).closest('li');
      if (!item) throw new Error(`no feature row for ${title}`);
      return item.textContent ?? '';
    };
    expect(status('Spending and transactions')).toContain('Live');
    expect(status('Real broker sync')).toContain('Live');
    expect(status('Family wealth view')).toContain('Coming soon');
    expect(status('Withdrawal advisor')).toContain('Coming soon');
    // The roadmap no longer lists spending or broker sync as future work.
    const future = roadmap.filter((phase) => phase.tag !== 'Live now').map((phase) => phase.items).join(' ');
    expect(future).not.toMatch(/broker sync|statement parsing|categorization/i);
  });

  it('shows the built-in names with an initial while the list loads and when it cannot load', async () => {
    let fail: (reason: Error) => void = () => {};
    getPublicInstitutions.mockReturnValue(new Promise((_resolve, reject) => { fail = reject; }));
    renderPage();
    const row = screen.getByRole('region', { name: 'Connects to' });
    const expectFallback = () => {
      for (const name of connectsTo) {
        expect(within(row).getByText(name)).toBeTruthy();
      }
      expect(row.querySelectorAll('img')).toHaveLength(0);
      expect(row.querySelectorAll('[data-logo="initial"]')).toHaveLength(connectsTo.length);
      expect(within(row).getByText('and thousands more')).toBeTruthy();
    };
    expectFallback();
    await act(async () => fail(new Error('Not found')));
    expectFallback();
  });

  it('keeps the built-in names when the list comes back empty', async () => {
    getPublicInstitutions.mockResolvedValue([]);
    renderPage();
    await act(async () => {});
    const row = screen.getByRole('region', { name: 'Connects to' });
    expect(row.querySelectorAll('[data-logo="initial"]')).toHaveLength(connectsTo.length);
  });

  it('shows institution logos from the public list, capped, each next to its name', async () => {
    const listed = Array.from({ length: CONNECTS_TO_MAX + 3 }, (_, index) => ({
      name: `Invented Bank ${index + 1}`,
      logoUrl: index === 1 ? null : `https://logos.example.com/${index + 1}.png`,
    }));
    getPublicInstitutions.mockResolvedValue(listed);
    const { container } = renderPage();
    const row = screen.getByRole('region', { name: 'Connects to' });
    await within(row).findByText('Invented Bank 1');
    const items = within(row).getAllByRole('listitem');
    expect(items.map((item) => item.getAttribute('title'))).toEqual(
      listed.slice(0, CONNECTS_TO_MAX).map((item) => item.name),
    );
    // Decorative images (empty alt) beside the printed name; a missing logo keeps the initial.
    const images = Array.from(row.querySelectorAll('img'));
    expect(images.map((img) => img.getAttribute('src'))).toEqual(
      listed.slice(0, CONNECTS_TO_MAX).flatMap((item) => (item.logoUrl ? [item.logoUrl] : [])),
    );
    for (const img of images) expect(img.getAttribute('alt')).toBe('');
    expect(row.querySelectorAll('[data-logo="initial"]')).toHaveLength(1);
    expect(within(row).getByText('and thousands more')).toBeTruthy();
    // The only images on the homepage are the ones the list named.
    expect(container.querySelectorAll('img')).toHaveLength(images.length);
  });

  it('does not label the previews as sample data', () => {
    const { container } = renderPage();
    expect(container.textContent ?? '').not.toMatch(/sample (data|figures)/i);
  });

  it('carries the trademark note and the logo credit', () => {
    renderPage();
    expect(screen.getByText(TRADEMARK_NOTE, { exact: false })).toBeTruthy();
    const credit = screen.getByRole('link', { name: 'Logos provided by Logo.dev' });
    expect(credit.getAttribute('href')).toBe('https://logo.dev');
  });

  it('opens and closes an FAQ answer', async () => {
    renderPage();
    const first = faqs[0];
    if (!first) throw new Error('no FAQ');
    const button = screen.getByRole('button', { name: first.question });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(first.answer)).toBeTruthy();
    await userEvent.click(button);
    expect(screen.queryByText(first.answer)).toBeNull();
  });

  it('sends every waitlist button to the waitlist', async () => {
    const onNavigate = vi.fn();
    renderPage(onNavigate);
    const buttons = screen.getAllByRole('button', { name: /join (the )?waitlist/i });
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    for (const button of buttons) {
      await userEvent.click(button);
    }
    expect(onNavigate).toHaveBeenCalledTimes(buttons.length);
    expect(onNavigate).toHaveBeenCalledWith('waitlist');
  });
});
