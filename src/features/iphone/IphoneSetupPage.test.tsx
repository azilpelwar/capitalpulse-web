import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import IphoneSetupPage from './IphoneSetupPage';
import { parsePhoneSetupHash, phoneSetupLink, shortcutIdFromUrl } from './contract';

const TOKEN = 'B'.repeat(43);
const SHORTCUT = 'https://www.icloud.com/shortcuts/abc123def456';

describe('iPhone setup link', () => {
  it('round-trips the code and shortcut through the #fragment', () => {
    const link = phoneSetupLink('https://app.example/', TOKEN, SHORTCUT);
    expect(link).toBe(`https://app.example/iphone-setup#c=${TOKEN}&s=abc123def456`);
    expect(parsePhoneSetupHash(new URL(link).hash)).toEqual({ code: TOKEN, shortcutUrl: SHORTCUT });
  });

  it('drops bad values', () => {
    expect(parsePhoneSetupHash('#c=short&s=../../evil')).toEqual({ code: null, shortcutUrl: null });
    expect(shortcutIdFromUrl('https://evil.example/shortcuts/abc123def456')).toBeNull();
  });
});

describe('IphoneSetupPage', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('shows copy and add buttons from the link', () => {
    window.history.replaceState(null, '', `/iphone-setup#c=${TOKEN}&s=abc123def456`);
    render(<IphoneSetupPage />);
    expect(screen.getByRole('button', { name: 'Copy setup code' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add shortcut' })).toHaveAttribute('href', SHORTCUT);
    expect(screen.getByLabelText('Setup steps')).toHaveTextContent('automation switch');
    // iOS 26 and older still make the Wallet automation by hand.
    expect(screen.getByTestId('older-ios-steps')).toHaveTextContent('Run Immediately');
  });

  it('explains a link without a code', () => {
    window.history.replaceState(null, '', '/iphone-setup');
    render(<IphoneSetupPage />);
    expect(screen.getByRole('alert')).toHaveTextContent('missing its setup code');
  });
});
