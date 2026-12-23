// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './copyText';

const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

describe('copyText', () => {
  afterEach(() => {
    if (realClipboard) Object.defineProperty(navigator, 'clipboard', realClipboard);
    else setClipboard(undefined);
    vi.restoreAllMocks();
  });

  it('uses the Clipboard API when it works', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    expect(await copyText('Abc12345#')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('Abc12345#');
  });

  it('falls back to execCommand when the Clipboard API is refused or missing', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    const exec = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });
    expect(await copyText('Abc12345#')).toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');

    setClipboard(undefined);
    exec.mockReturnValue(false);
    expect(await copyText('Abc12345#')).toBe(false);
  });
});
