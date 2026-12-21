import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { faqs } from '@/features/marketing/landingContent';

// Google's OAuth homepage review needs the purpose, the Google data use and a
// privacy link in the HTML itself, without running JavaScript.
describe('static home page in index.html', () => {
  const html = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');

  it('describes the app and Google data use without JavaScript', () => {
    expect(html).toContain('id="static-home"');
    expect(html).toContain('How CapitalPulse uses your Google data');
    expect(html).toContain('gmail.readonly');
    expect(html).toContain('Limited Use');
  });

  it('links to the privacy policy', () => {
    expect(html).toContain('<a href="/privacy">Privacy Policy</a>');
  });

  it('hides the static copy once JavaScript runs', () => {
    expect(html).toContain("classList.add('js')");
    expect(html).toContain('.js #static-home { display: none; }');
  });
});

describe('landing FAQ', () => {
  it('explains Google data use', () => {
    expect(faqs.some((f) => f.question === 'How does CapitalPulse use my Google data?')).toBe(true);
  });
});
