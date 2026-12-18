import { afterEach, describe, expect, it, vi } from 'vitest';

const apiRequest = vi.fn();
vi.mock('@/lib/api/client', () => ({
  apiRequest: (...a: unknown[]) => apiRequest(...a),
}));

import { spendingService } from '@/services/spending';

describe('spending service', () => {
  afterEach(() => apiRequest.mockReset());

  it('asks Plaid for a card (spending) link token and exchange', async () => {
    apiRequest.mockResolvedValue({ link_token: 'link-x', expiration: 'x', success: true });
    await spendingService.createSpendingLinkToken();
    await spendingService.exchangeSpendingPublicToken('public-x');
    expect(apiRequest.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST',
      body: { action: 'create_link_token', purpose: 'spending' },
    });
    expect(apiRequest.mock.calls[1]?.[1]).toMatchObject({
      body: { action: 'exchange_token', public_token: 'public-x', purpose: 'spending' },
    });
  });

  it('calls the public widget endpoint with the token header and no Clerk auth', async () => {
    apiRequest.mockResolvedValue({ currency: 'CAD' });
    await spendingService.getWidgetSummary('tok_example', 'America/Toronto');
    expect(apiRequest).toHaveBeenCalledWith(
      '/spending/widget',
      expect.objectContaining({
        query: { tz: 'America/Toronto' },
        skipAuth: true,
        extraHeaders: { 'X-Widget-Token': 'tok_example' },
      }),
    );
  });

  it('encodes ids and sends merchant categories', async () => {
    apiRequest.mockResolvedValue({ revoked: true });
    await spendingService.revokeWidgetToken('a/b');
    expect(apiRequest.mock.calls[0]?.[0]).toBe('/spending/widget-tokens/a%2Fb');
    apiRequest.mockResolvedValue({ updated: 2 });
    await spendingService.setMerchantCategory('Example Grocer', 'groceries');
    expect(apiRequest.mock.calls[1]?.[1]).toMatchObject({
      method: 'PUT',
      body: { merchant: 'Example Grocer', category: 'groceries' },
    });
  });

  it('throws when the client returns nothing', async () => {
    apiRequest.mockResolvedValue(undefined);
    await expect(spendingService.getSpendingSummary('UTC')).rejects.toThrow('Failed to load spending');
  });
});
