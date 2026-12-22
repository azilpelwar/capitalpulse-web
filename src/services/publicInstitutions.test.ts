import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_CONFIG } from '@/lib/api/client';
import {
  cachedPublicInstitutions,
  getPublicInstitutions,
  parsePublicInstitutions,
  resetPublicInstitutionsCache,
} from '@/services/publicInstitutions';

const BODY = {
  institutions: [
    { name: 'Northgate Bank', logoUrl: 'https://logos.example.com/northgate.png' },
    { name: ' Maple Brokerage ', logoUrl: '' },
    { name: 'northgate bank', logoUrl: 'https://logos.example.com/again.png' },
    { name: '', logoUrl: 'https://logos.example.com/blank.png' },
    { logoUrl: 'https://logos.example.com/nameless.png' },
    null,
    'Harbour',
  ],
};

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

describe('parsePublicInstitutions', () => {
  it('keeps well-formed rows, one per name', () => {
    expect(parsePublicInstitutions(BODY)).toEqual([
      { name: 'Northgate Bank', logoUrl: 'https://logos.example.com/northgate.png' },
      { name: 'Maple Brokerage', logoUrl: null },
    ]);
  });

  it('answers an empty list for anything that is not the contract', () => {
    for (const body of [undefined, null, {}, { institutions: 'x' }, []]) {
      expect(parsePublicInstitutions(body)).toEqual([]);
    }
  });
});

describe('getPublicInstitutions', () => {
  const baseUrl = API_CONFIG.BASE_URL;
  const fetchMock = vi.fn();

  beforeEach(() => {
    API_CONFIG.BASE_URL = 'https://api.example.test';
    resetPublicInstitutionsCache();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    API_CONFIG.BASE_URL = baseUrl;
    vi.unstubAllGlobals();
  });

  it('calls the public endpoint with no auth header and keeps the answer for the session', async () => {
    fetchMock.mockResolvedValue(ok(BODY));
    const [first, second] = await Promise.all([getPublicInstitutions(), getPublicInstitutions()]);
    const third = await getPublicInstitutions();
    expect(first).toHaveLength(2);
    expect(second).toBe(first);
    expect(third).toBe(first);
    expect(cachedPublicInstitutions()).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.test/public/institutions');
    expect(init.method).toBe('GET');
    expect(JSON.stringify(init.headers ?? {})).not.toMatch(/authorization/i);
  });

  it('rejects on a 404 and tries again next time', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"message":"Not found"}', { status: 404 }));
    await expect(getPublicInstitutions()).rejects.toThrow();
    expect(cachedPublicInstitutions()).toBeNull();
    fetchMock.mockResolvedValueOnce(ok(BODY));
    await expect(getPublicInstitutions()).resolves.toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
