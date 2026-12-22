import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { AUTH_SLIDES } from '@/features/auth/authSlides';
import { TRADEMARK_NOTE, connectsTo } from '@/features/marketing/landingContent';

const { getPublicInstitutions } = vi.hoisted(() => ({ getPublicInstitutions: vi.fn() }));
vi.mock('@/services/publicInstitutions', () => ({
  getPublicInstitutions,
  cachedPublicInstitutions: () => null,
}));

beforeEach(() => {
  getPublicInstitutions.mockReset();
  getPublicInstitutions.mockRejectedValue(new Error('not deployed'));
});

function renderLayout() {
  return render(
    <MemoryRouter>
      <AuthLayout title="Sign in" subtitle="Welcome back." footer={<p>Terms line</p>}>
        <form aria-label="Sign-in form">
          <input aria-label="Email address" />
        </form>
      </AuthLayout>
    </MemoryRouter>,
  );
}

describe('AuthLayout', () => {
  afterEach(() => vi.useRealTimers());

  it('puts the form before the previews, so it is first on a phone', () => {
    renderLayout();
    const form = screen.getByRole('form', { name: 'Sign-in form' });
    const previews = screen.getByRole('region', { name: 'Product previews' });
    expect(form.compareDocumentPosition(previews) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
    expect(screen.getByText('Terms line')).toBeTruthy();
  });

  it('previews net worth, the holdings map, spending and AI chat, and nothing that is not built', () => {
    const { container } = renderLayout();
    expect(AUTH_SLIDES.map((slide) => slide.id)).toEqual(['net-worth', 'holdings', 'spending', 'chat']);
    expect(screen.getByText('One net worth, in your currency')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Show preview \d of 4/ })).toHaveLength(4);
    expect(container.textContent ?? '').not.toMatch(/family/i);
    expect(container.textContent ?? '').not.toMatch(/plaid|kite\b/i);
  });

  it('draws the previews without images, and does not label them as sample data', async () => {
    const { container } = renderLayout();
    await act(async () => {});
    expect(container.querySelectorAll('img')).toHaveLength(0);
    expect(container.textContent ?? '').not.toMatch(/sample (data|figures)/i);
  });

  it('shows institution logos from the public list, and no other image', async () => {
    const listed = [
      { name: 'Invented Bank', logoUrl: 'https://logos.example.com/bank.png' },
      { name: 'Invented Broker', logoUrl: 'https://logos.example.com/broker.png' },
    ];
    getPublicInstitutions.mockResolvedValue(listed);
    const { container } = renderLayout();
    // Tiles only here; the name stays in the page for screen readers.
    expect(await screen.findByText('Invented Bank')).toBeTruthy();
    const images = Array.from(container.querySelectorAll('img'));
    expect(images.map((img) => img.getAttribute('src'))).toEqual(listed.map((item) => item.logoUrl));
    for (const img of images) expect(img.getAttribute('alt')).toBe('');
  });

  it('names what it connects to and carries the trademark note', () => {
    renderLayout();
    for (const name of connectsTo) {
      expect(screen.getByText(name)).toBeTruthy();
    }
    expect(screen.getByText(TRADEMARK_NOTE, { exact: false })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Logos provided by Logo.dev' }).getAttribute('href')).toBe(
      'https://logo.dev',
    );
    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('/privacy');
  });
});
