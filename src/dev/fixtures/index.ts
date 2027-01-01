/**
 * Every API response the DEV preview (`/dev/app/...`) can give, in one list.
 *
 * To add an endpoint: write (or import) the sample data in a file in this
 * folder and add one line here. The first matching line wins.
 *
 *   get('/thing', DATA)                         fixed JSON
 *   get('/thing/:id', ({ params }) => ...)      from the request (params, url, body, scenario)
 *   post('/thing', () => json({ message: 'No' }, 409))   another status
 *
 * A request with no line here answers 404 and logs
 * "[fixtures] no fixture for METHOD /path" in the browser console.
 * Sample data must be invented: no real people, accounts, merchants or amounts.
 */
import { any, del, get, post, put, type FixtureRoute } from '@/dev/fixtureFetch';
import { chatFixture, memoriesFixture } from '@/dev/fixtures/chat';
import {
  brokerStatusFixture,
  captureReviewFixture,
  captureTokensFixture,
  casStatusFixture,
  catalogFixture,
  gmailStatusFixture,
  plaidFixture,
  questradeStatusFixture,
} from '@/dev/fixtures/connections';
import { publicInstitutionsFixture } from '@/dev/fixtures/publicInstitutions';
import { holdingsPortfolioFixture, holdingsWriteFixture } from '@/dev/fixtures/holdings';
import { accountDeleteFixture, accountExportFixture } from '@/dev/fixtures/account';
import { insightPreferencesGetFixture, insightPreferencesPostFixture } from '@/dev/fixtures/insights';
import { smartInsightsFixture } from '@/dev/fixtures/smartInsights';
import { MANY_SCENARIO, manyAnalyticsFixture, manyPortfolioFixture } from '@/dev/fixtures/manyHoldings';
import { overviewAnalyticsFixture, overviewPortfolioFixture } from '@/dev/fixtures/overview';
import { analyticsFixture, exchangeRatesFixture } from '@/dev/fixtures/portfolio';
import {
  spendingAccountsFixture,
  spendingCategoriesFixture,
  spendingMatchesFixture,
  accountKindsFixture,
  statementImportFixture,
  statementImportsFixture,
} from '@/dev/fixtures/reconciliation';
import { sparklinesFixture } from '@/dev/fixtures/sparklines';
import { setCountsAsFixture, transactionsFixture } from '@/dev/fixtures/spendingTransactions';
import { spendingSummaryFixture, widgetTokensFixture } from '@/dev/fixtures/spending';
import {
  cancelPlanFixture,
  spendingMonthlyFixture,
  spendingPeriodFixture,
  spendingRecurringFixture,
  spendingReviewFixture,
} from '@/dev/fixtures/spendingPeriod';

export const FIXTURES: readonly FixtureRoute[] = [
  // Overview redesign: today's move per holding and history `current` (first match wins)
  // The Holdings preview gets its richer rows; every other page gets the Overview rows.
  // `?scenario=many`: about 190 holdings with a long tail, raw keys, unknown cost (any page).
  get('/portfolio', (request) =>
    request.scenario === MANY_SCENARIO
      ? manyPortfolioFixture()
      : window.location.pathname.startsWith('/dev/app/portfolio')
      ? holdingsPortfolioFixture(request)
      : overviewPortfolioFixture(request),
  ),
  get('/analytics', (request) =>
    request.scenario === MANY_SCENARIO ? manyAnalyticsFixture(request) : overviewAnalyticsFixture(request),
  ),

  // Overview, Holdings
  get('/portfolio/sparklines', sparklinesFixture),
  post('/portfolio', holdingsWriteFixture),
  put('/portfolio/:symbol', holdingsWriteFixture),
  del('/portfolio/:symbol', holdingsWriteFixture),
  get('/analytics', analyticsFixture),
  post('/currency-convert', exchangeRatesFixture),

  // Spending
  get('/spending/summary', spendingSummaryFixture),
  get('/spending/widget-tokens', widgetTokensFixture),
  get('/spending/capture-tokens', captureTokensFixture),
  get('/spending/capture/review', captureReviewFixture),
  get('/spending/period', spendingPeriodFixture),
  get('/spending/review', spendingReviewFixture),
  put('/spending/period', { currency: 'CAD' }),
  get('/spending/transactions', transactionsFixture),
  put('/spending/transactions', setCountsAsFixture),
  get('/spending/monthly', spendingMonthlyFixture),
  get('/spending/recurring', spendingRecurringFixture),
  post('/spending/recurring/cancel-plan', cancelPlanFixture),
  get('/spending/categories', spendingCategoriesFixture),
  put('/spending/merchant-category', { updated: 1 }),
  get('/spending/matches', spendingMatchesFixture),
  put('/spending/matches', { saved: true }),
  get('/spending/accounts', spendingAccountsFixture),
  get('/spending/statements/mappings', { mappings: [] }),
  get('/spending/account-kinds', accountKindsFixture),
  get('/spending/imports', statementImportsFixture),
  post('/spending/imports', { id: '00000000-0000-4000-8000-000000000002' }),
  get('/spending/imports/:id', statementImportFixture),
  post('/spending/imports/:id/files', { fileId: 'file-1' }),
  del('/spending/imports/:id/files/:fileId', { removed: true }),
  put('/spending/imports/:id/accounts', { saved: true }),
  post('/spending/imports/:id/preview', { started: true }),
  post('/spending/imports/:id/apply', { started: true }),
  post('/spending/imports/:id/undo', { undone: true }),
  put('/spending/accounts/:id/kind', { saved: true }),
  post('/cas/imports/:id/dismiss', { dismissed: true }),

  // Public pages: "Connects to" logos (no sign-in)
  get('/public/institutions', publicInstitutionsFixture),

  // Connections
  get('/connections/catalog', catalogFixture),
  get('/broker/status', brokerStatusFixture),
  post('/plaid', plaidFixture),
  get('/questrade/status', questradeStatusFixture),
  get('/cas/status', casStatusFixture),
  get('/gmail/status', gmailStatusFixture),

  // Insights
  get('/insights/preferences', insightPreferencesGetFixture),
  post('/insights/preferences', insightPreferencesPostFixture),
  post('/insights/smart', smartInsightsFixture),

  // Settings > Data and privacy
  get('/account/export', accountExportFixture),
  post('/account/delete', accountDeleteFixture),

  // AI Chat and Settings > Memories (existing feature mocks)
  any('/memories/*', memoriesFixture),
  any('/memories', memoriesFixture),
  any('/conversations/*', chatFixture),
  any('/conversations', chatFixture),
  any('/chat/*', chatFixture),
  any('/chat', chatFixture),
  get('/chart', chatFixture),
];
