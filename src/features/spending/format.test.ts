import { describe, expect, it } from 'vitest';
import {
  displayMerchant,
  formatAgo,
  formatMoney,
  formatMonthDelta,
  formatShortDate,
  minutesSince,
  monthSoFarLabel,
} from '@/features/spending/format';
import { isSummaryStale, newestSyncAt, STALE_AFTER_MS } from '@/features/spending/freshness';
import { kioskUrlFor, tokenFromHash } from '@/features/spending/kioskToken';
import { FIXED_NOW, makeSummary } from '@/features/spending/testFixtures';

describe('formatMoney', () => {
  it('uses the summary currency with a narrow symbol', () => {
    expect(formatMoney(1234.5, 'CAD', { locale: 'en-CA' })).toBe('$1,234.50');
    expect(formatMoney(1234.5, 'CAD', { locale: 'en-CA', whole: true })).toBe('$1,235');
    expect(formatMoney(99, 'INR', { locale: 'en-IN' })).toBe('₹99.00');
  });

  it('signs deltas and survives bad input', () => {
    expect(formatMoney(5, 'USD', { locale: 'en-US', signed: true })).toBe('+$5.00');
    expect(formatMoney(Number.NaN, 'USD', { locale: 'en-US' })).toBe('$0.00');
    expect(formatMoney(5, 'NOT_A_CODE')).toBe('5.00 NOT_A_CODE');
  });
});

describe('time helpers', () => {
  it('formats ages', () => {
    expect(minutesSince(null, FIXED_NOW)).toBeNull();
    expect(formatAgo(null, FIXED_NOW)).toBe('never');
    expect(formatAgo(new Date(FIXED_NOW - 20_000).toISOString(), FIXED_NOW)).toBe('just now');
    expect(formatAgo(new Date(FIXED_NOW - 5 * 60_000).toISOString(), FIXED_NOW)).toBe('5 min ago');
    expect(formatAgo(new Date(FIXED_NOW - 3 * 3_600_000).toISOString(), FIXED_NOW)).toBe('3 h ago');
    expect(formatAgo(new Date(FIXED_NOW - 72 * 3_600_000).toISOString(), FIXED_NOW)).toBe('3 days ago');
  });

  it('keeps date-only strings on their calendar day', () => {
    expect(formatShortDate('2026-12-01', 'en-US')).toBe('Dec 1');
  });

  it('describes month-to-date vs last month', () => {
    expect(formatMonthDelta(1200, 1000, 'CAD')?.direction).toBe('more');
    expect(formatMonthDelta(800, 1000, 'CAD')?.text).toMatch(/less than this point last month/);
    expect(formatMonthDelta(1000, 1000, 'CAD')?.direction).toBe('same');
    expect(formatMonthDelta(1000, null, 'CAD')).toBeNull();
  });
});

describe('freshness', () => {
  it('finds the newest sync and flags stale data after 6 hours', () => {
    const summary = makeSummary();
    expect(newestSyncAt(summary.sources)).toBe('2026-12-14T13:00:00.000Z');
    expect(isSummaryStale(summary, FIXED_NOW)).toBe(false);
    expect(isSummaryStale(summary, Date.parse('2026-12-14T13:00:00.000Z') + STALE_AFTER_MS + 1)).toBe(true);
  });

  it('treats never-synced sources as stale and no sources as not stale', () => {
    const never = makeSummary({
      sources: [{ source: 'plaid', institution: 'Example Bank', lastSyncAt: null, status: 'login_required' }],
    });
    expect(isSummaryStale(never, FIXED_NOW)).toBe(true);
    expect(isSummaryStale(makeSummary({ sources: [] }), FIXED_NOW)).toBe(false);
  });
});

describe('kiosk token helpers', () => {
  it('builds the kiosk URL with the token in the hash', () => {
    expect(kioskUrlFor('tok_example', 'https://app.example.com')).toBe(
      'https://app.example.com/kiosk#t=tok_example',
    );
    expect(kioskUrlFor('tok_example', 'https://app.example.com', { compact: true })).toBe(
      'https://app.example.com/kiosk?compact=1#t=tok_example',
    );
  });

  it('reads the token from the hash', () => {
    expect(tokenFromHash('#t=abc')).toBe('abc');
    expect(tokenFromHash('#/t=abc&x=1')).toBe('abc');
    expect(tokenFromHash('')).toBeNull();
    expect(tokenFromHash('#other=1')).toBeNull();
  });
});

describe('monthSoFarLabel', () => {
  it('ends in "so far" exactly once', () => {
    expect(monthSoFarLabel('December 2026')).toBe('December 2026 so far');
    expect(monthSoFarLabel('December 2026 so far')).toBe('December 2026 so far');
  });
});

describe('displayMerchant', () => {
  it.each([
    ['EXAMPLE?S FOOD HALL', "EXAMPLE'S FOOD HALL"],
    ['Example\uFFFDs', "Example's"],
    ['O?SAMPLE PUB', "O'SAMPLE PUB"],
    ['L?EXEMPLE', "L'EXEMPLE"],
    // A lost accent is not an apostrophe, and a real question mark stays.
    ['MONTR?AL SAMPLE', 'MONTR?AL SAMPLE'],
    ['D?JEUNER', 'D?JEUNER'],
    ['WHAT? SAMPLE', 'WHAT? SAMPLE'],
  ])('%s', (raw, shown) => {
    expect(displayMerchant(raw)).toBe(shown);
  });
});
