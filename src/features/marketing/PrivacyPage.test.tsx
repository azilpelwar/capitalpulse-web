import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PrivacyPage from '@/features/marketing/PrivacyPage';
import { Footer } from '@/features/marketing/sections/Footer';
import { PRIVACY_CONTACT_EMAIL, privacySections } from '@/features/marketing/privacyContent';
import { lightPalette } from '@/design/tokens';
import type { LandingChromeProps } from '@/features/marketing/sections/types';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/privacy']}>
      <PrivacyPage />
    </MemoryRouter>,
  );
}

describe('PrivacyPage', () => {
  it('renders without sign-in and shows every section', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeTruthy();
    for (const section of privacySections) {
      expect(screen.getByRole('heading', { level: 2, name: section.title })).toBeTruthy();
    }
  });

  it('covers the providers and commitments Google and Plaid ask for', () => {
    const { container } = renderPage();
    const text = container.textContent ?? '';
    for (const term of ['Plaid', 'Clerk', 'Google', 'Amazon Web Services', 'Cloudflare']) {
      expect(text).toContain(term);
    }
    expect(text).toContain('We do not sell your data');
    expect(text).toContain('delete your account');
  });

  it('links to the Plaid end user policy and a contact address', () => {
    renderPage();
    const plaid = screen.getByRole('link', { name: 'Plaid End User Privacy Policy' });
    expect(plaid.getAttribute('href')).toBe('https://plaid.com/legal/#end-user-privacy-policy');
    const mail = screen.getByRole('link', { name: PRIVACY_CONTACT_EMAIL });
    expect(mail.getAttribute('href')).toBe(`mailto:${PRIVACY_CONTACT_EMAIL}`);
  });
});

describe('Footer', () => {
  it('links to the privacy policy', () => {
    const chrome = { p: lightPalette } as LandingChromeProps;
    render(
      <MemoryRouter>
        <Footer {...chrome} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy');
  });
});
