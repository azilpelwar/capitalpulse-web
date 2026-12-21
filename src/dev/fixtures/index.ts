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
import { any, get, post, type FixtureRoute } from '@/dev/fixtureFetch';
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
import { insightPreferencesGetFixture, insightPreferencesPostFixture } from '@/dev/fixtures/insights';
import { analyticsFixture, exchangeRatesFixture, portfolioFixture } from '@/dev/fixtures/portfolio';
import { spendingSummaryFixture, widgetTokensFixture } from '@/dev/fixtures/spending';
import { cancelPlanFixture, spendingPeriodFixture, spendingRecurringFixture } from '@/dev/fixtures/spendingPeriod';

export const FIXTURES: readonly FixtureRoute[] = [
  // Overview, Holdings
  get('/portfolio', portfolioFixture),
  get('/analytics', analyticsFixture),
  post('/currency-convert', exchangeRatesFixture),

  // Spending
  get('/spending/summary', spendingSummaryFixture),
  get('/spending/widget-tokens', widgetTokensFixture),
  get('/spending/capture-tokens', captureTokensFixture),
  get('/spending/capture/review', captureReviewFixture),
  get('/spending/period', spendingPeriodFixture),
  get('/spending/recurring', spendingRecurringFixture),
  post('/spending/recurring/cancel-plan', cancelPlanFixture),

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

  // AI Chat and Settings > Memories (existing feature mocks)
  any('/memories/*', memoriesFixture),
  any('/memories', memoriesFixture),
  any('/conversations/*', chatFixture),
  any('/conversations', chatFixture),
  any('/chat/*', chatFixture),
  any('/chat', chatFixture),
  get('/chart', chatFixture),
];
