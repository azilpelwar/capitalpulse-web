/**
 * Settings > Data and privacy for the DEV preview. Nothing is deleted anywhere:
 * the answers only follow the backend contract.
 *
 *   GET  /account/export   a small invented export document
 *   POST /account/delete   200 by default; page `?scenario=` picks a failure:
 *     delete-unavailable  503 ACCOUNT_DELETE_UNAVAILABLE (nothing deleted)
 *     delete-error        500 INTERNAL
 *     delete-missing      404 (endpoint not deployed yet)
 *     delete-identity     200 with identityDeleted: false
 *     export-missing      GET /account/export answers 404
 */
import { json, type FixtureRequest } from '@/dev/fixtureFetch';

const apiError = (code: string, message: string, status: number): Response =>
  json({ error: { code, message }, requestId: 'req_preview' }, status);

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export function accountExportFixture({ scenario }: FixtureRequest): unknown {
  if (scenario === 'export-missing') return json({ message: 'Not Found' }, 404);
  return {
    format: 'capitalpulse.account-export',
    version: 1,
    generatedAt: new Date().toISOString(),
    profile: { user_id: 'user_dev_preview', first_name: 'Alex', last_name: 'Morgan', email: 'alex.morgan@example.com' },
    connections: { plaid: [], gmail: [], brokers: [], disconnected: [], indiaAccounts: [], indiaIdentity: [], widgetLinks: [], captureLinks: [] },
    accounts: { investment: [], bank: [] },
    portfolios: [{ id: 1, name: 'My Portfolio' }],
    holdings: [{ id: 10, symbol: 'ZEXM.TO', shares: 10, average_price: 9, current_value: 120, currency: 'CAD' }],
    watchlist: [],
    transactions: { investment: [], mutualFund: [], spending: [] },
    categories: { merchantOverrides: [], custom: [], keywordRules: [] },
    memories: [],
    chat: { conversations: [], messages: [], pendingActions: [] },
    settings: { insightPreferences: [], recurringCancelPlans: [], statementMappings: [], emailReviewRules: [] },
    history: { portfolioSnapshots: [], holdingSnapshots: [] },
    imports: { statements: [], positions: [], mutualFundFolios: [], statementJobs: [], emailAlerts: [], captureEvents: [] },
    securities: [],
    other: {},
    omitted: [],
  };
}

export async function accountDeleteFixture({ body, scenario }: FixtureRequest): Promise<unknown> {
  // Long enough to see the "Deleting…" state.
  await wait(900);
  const request = (body ?? {}) as { confirm?: unknown; comment?: unknown };
  if (request.confirm !== 'DELETE') {
    return apiError('INVALID_INPUT', 'confirm must be DELETE', 400);
  }
  if (typeof request.comment === 'string' && request.comment.length > 500) {
    return apiError('INVALID_INPUT', 'comment is too long', 400);
  }
  switch (scenario) {
    case 'delete-unavailable':
      return apiError('ACCOUNT_DELETE_UNAVAILABLE', 'Account deletion is not configured', 503);
    case 'delete-error':
      return apiError('INTERNAL', 'Something went wrong', 500);
    case 'delete-missing':
      return json({ message: 'Not Found' }, 404);
    case 'delete-identity':
      return { deleted: true, identityDeleted: false, sources: { plaid: { removed: 0, failed: 0 }, google: { revoked: 0, failed: 0 } } };
    default:
      return { deleted: true, identityDeleted: true, sources: { plaid: { removed: 2, failed: 0 }, google: { revoked: 1, failed: 0 } } };
  }
}
