import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIXTURE_API_BASE, createFixtureFetch, del, get, json, post } from '@/dev/fixtureFetch';

const passthrough = vi.fn(async () => new Response('real'));

const fixtureFetch = createFixtureFetch(
  [
    get('/portfolio', { success: true, data: [] }),
    get('/portfolio/:symbol', ({ params }) => ({ symbol: params.symbol })),
    post('/insights/preferences', ({ body }) => ({ echoed: body })),
    del('/things/:id', () => new Response(null, { status: 204 })),
    get('/files/*', ({ path }) => ({ path })),
    get('/teapot', () => json({ message: 'short and stout' }, 418)),
  ],
  { passthrough: passthrough as unknown as typeof fetch },
);

afterEach(() => {
  passthrough.mockClear();
  vi.restoreAllMocks();
});

describe('createFixtureFetch', () => {
  it('answers a registered endpoint with JSON', async () => {
    const res = await fixtureFetch(`${FIXTURE_API_BASE}/portfolio`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, data: [] });
  });

  it('matches by method, path params and wildcards', async () => {
    expect(await (await fixtureFetch(`${FIXTURE_API_BASE}/portfolio/ACME%20X`)).json()).toEqual({ symbol: 'ACME X' });
    expect((await fixtureFetch(`${FIXTURE_API_BASE}/things/9`, { method: 'DELETE' })).status).toBe(204);
    expect(await (await fixtureFetch(`${FIXTURE_API_BASE}/files/a/b`)).json()).toEqual({ path: '/files/a/b' });
  });

  it('passes the parsed JSON body to the handler', async () => {
    const res = await fixtureFetch(`${FIXTURE_API_BASE}/insights/preferences`, {
      method: 'POST',
      body: JSON.stringify({ action: 'mute', key: 'concentration' }),
    });
    expect(await res.json()).toEqual({ echoed: { action: 'mute', key: 'concentration' } });
  });

  it('lets a handler choose the status', async () => {
    expect((await fixtureFetch(`${FIXTURE_API_BASE}/teapot`)).status).toBe(418);
  });

  it('answers 404 and names the missing route when nothing is registered', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await fixtureFetch(`${FIXTURE_API_BASE}/unknown?x=1`, { method: 'PUT' });
    expect(res.status).toBe(404);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('PUT /unknown'));
  });

  it('leaves non-API requests to the real fetch', async () => {
    const res = await fixtureFetch('/src/main.tsx');
    expect(await res.text()).toBe('real');
    expect(passthrough).toHaveBeenCalledTimes(1);
  });
});
