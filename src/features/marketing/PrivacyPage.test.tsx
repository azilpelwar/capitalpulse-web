import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PrivacyPage from '@/features/marketing/PrivacyPage';
import { Footer } from '@/features/marketing/sections/Footer';
import {
  PRIVACY_CONTACT_EMAIL,
  PRIVACY_LAST_UPDATED,
  privacySections,
  privacySummary,
} from '@/features/marketing/privacyContent';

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

describe('PrivacyPage layout', () => {
  it('shows the date it was last updated', () => {
    renderPage();
    expect(PRIVACY_LAST_UPDATED).toBe('December 21, 2026');
    expect(screen.getByText(`Last updated: ${PRIVACY_LAST_UPDATED}`)).toBeTruthy();
  });

  it('has an "On this page" nav and a phone jump list that reach every section', () => {
    const { container } = renderPage();
    const navs = screen.getAllByRole('navigation', { name: 'On this page', hidden: true });
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      const hrefs = Array.from(nav.querySelectorAll('a')).map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual([...privacySections.map((s) => `#${s.id}`), '#contact']);
    }
    for (const section of privacySections) {
      expect(container.querySelector(`section#${section.id}`)).toBeTruthy();
    }
    expect(container.querySelector('section#contact')).toBeTruthy();
  });

  it('closes the phone jump list after a jump', () => {
    const { container } = renderPage();
    const details = container.querySelector('details');
    if (!details) throw new Error('jump list missing');
    details.setAttribute('open', '');
    const link = details.querySelector('a');
    if (!link) throw new Error('jump link missing');
    link.click();
    expect(details.hasAttribute('open')).toBe(false);
    expect(window.location.hash).toBe(`#${privacySections[0]?.id}`);
  });

  it('marks the optional sections with a tag instead of in the title', () => {
    renderPage();
    const optional = privacySections.filter((s) => s.optional);
    expect(optional.map((s) => s.id)).toEqual(['gmail', 'iphone', 'questrade', 'india-cas']);
    expect(screen.getAllByText('Optional')).toHaveLength(optional.length);
  });
});

describe('The short version', () => {
  const policyText = privacySections
    .flatMap((s) => [...(s.paragraphs ?? []), ...(s.bullets ?? [])])
    .join('\n');

  it('only restates sentences that are in the full policy', () => {
    expect(privacySummary.length).toBeGreaterThan(0);
    for (const item of privacySummary) {
      expect(item.sources.length).toBeGreaterThan(0);
      for (const source of item.sources) {
        expect(policyText).toContain(source);
      }
    }
  });

  it('says how to delete without the "no need to write to us" aside', () => {
    const { container } = renderPage();
    expect(container.textContent ?? '').not.toMatch(/no need to write to us/i);
    expect(container.textContent ?? '').not.toMatch(/writing to us/i);
    const remove = privacySummary.find((item) => item.icon === 'trash');
    expect(remove?.text).toMatch(/delete your whole account in Settings\.$/);
  });

  it('is shown on the page', () => {
    renderPage();
    expect(screen.getByText('The short version')).toBeTruthy();
    for (const item of privacySummary) {
      expect(screen.getByText(item.title)).toBeTruthy();
      expect(screen.getByText(item.text)).toBeTruthy();
    }
  });
});

describe('Deleting your account', () => {
  const retention = privacySections.find((s) => s.id === 'retention-and-deletion');
  const text = (retention?.paragraphs ?? []).join(' ');

  it('says people can delete and download their data themselves in Settings', () => {
    expect(text).toContain('yourself in Settings, at any time');
    expect(text).toContain('download a copy of your data there');
    // The email route stays as an alternative.
    expect(text).toContain('within 30 days');
  });

  it('discloses the optional, anonymous deletion feedback', () => {
    expect(text).toContain('you can choose to tell us why');
    expect(text).toContain('This is optional');
    expect(text).toContain('without your name, email address or account ID');
    expect(text).toContain('we keep it after your account is deleted');
  });
});

describe('Footer', () => {
  it('links to the privacy policy', () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy');
  });
});
