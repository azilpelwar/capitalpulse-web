import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { AUTH_SLIDES } from '@/features/auth/authSlides';
import { TRADEMARK_NOTE, connectsTo } from '@/features/marketing/landingContent';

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

  it('draws previews from sample data, with no images or logo requests', () => {
    const { container } = renderLayout();
    expect(container.querySelectorAll('img')).toHaveLength(0);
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
