/**
 * Routes and interaction steps for `npm run ui:check` (scripts/ui-check.mjs).
 *
 * Each route:
 *   name       short id, used in screenshot names and with --only=
 *   path       URL path on the dev server (use the /dev/app/... previews)
 *   waitFor    optional Playwright selector that must be visible before checking
 *   viewports  optional: ['mobile'] or ['desktop'] to limit where it runs
 *   steps      optional interactions, run in order after the first screenshot
 *
 * Steps (one key each; add `only: 'mobile' | 'desktop'` to limit a step):
 *   { click: 'role=button[name="Add holding"]' }   click (mouse)
 *   { tap: 'role=button[name="Spending"]' }        tap on touch, click on desktop
 *   { hover: '[data-tile="a"]' }
 *   { fill: ['role=textbox[name="Search"]', 'acme'] }
 *   { press: 'Escape' }
 *   { scroll: 'bottom' }  |  { scroll: 'top' }  |  { scroll: 'text=Recent transactions' }
 *   { expectText: 'Net worth' }  |  { expectNoText: 'Something went wrong' }
 *   { expectVisible: 'role=dialog' }  |  { expectHidden: 'role=dialog' }
 *   { expectUrl: '/dev/app/spending' }             substring or RegExp
 *   { wait: 300 }
 *   { screenshot: 'menu-open' }                    extra screenshot with that suffix
 *   async ({ page, viewport, theme, expect, shot }) => { ... }   anything else (Playwright page)
 *
 * Selectors are Playwright selectors: role=..., text=..., CSS.
 * After the steps the sideways-scroll check runs again and a "-after" screenshot is saved.
 */

/** Console errors that are not the app's fault. Keep this list short and specific. */
export const IGNORED_CONSOLE = [
  // Fonts and other third-party assets are answered empty by the check itself.
  /Failed to load resource: net::ERR_/,
];

const HIDE = 'role=button[name="Hide amounts"] >> visible=true';
const SHOW = 'role=button[name="Show amounts"] >> visible=true';

// ---- Spending (redesign/spending): begin ----
const isoDay = (daysAgo) => new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);

const SPENDING_STEPS = [
  // Hide amounts masks the headline, the insight sentences and the chart axis; then restore.
  { tap: HIDE },
  { expectText: '••••' },
  async function noAmountLeftOnScreen({ page }) {
    const text = await page.locator('main, body').first().innerText();
    const leak = text.match(/\$\s?\d[\d,]*(\.\d\d)?/);
    if (leak) throw new Error(`amount still visible with hide amounts on: "${leak[0]}"`);
  },
  { screenshot: 'amounts-hidden' },
  { tap: SHOW },

  // Date range: a preset, then a custom range, then back.
  { tap: '[data-preset="last_month"]' },
  { expectText: 'Spent in ' },
  { tap: '[data-preset="custom"]' },
  { expectVisible: 'role=form[name="Custom date range"]' },
  { screenshot: 'custom-range' },
  async function pickCustomRange({ page }) {
    await page.locator('input[type="date"]').nth(0).fill(isoDay(40));
    await page.locator('input[type="date"]').nth(1).fill(isoDay(10));
  },
  { tap: 'role=button[name="Apply"]' },
  { expectText: 'Spent, ' },
  { expectHidden: 'role=form[name="Custom date range"]' },
  { tap: '[data-preset="custom"]' },
  { tap: 'role=button[name="Cancel"]' },
  { expectHidden: 'role=form[name="Custom date range"]' },
  { tap: '[data-preset="this_month"]' },
  { expectText: 'Spent so far in ' },

  // Insights: menu opens and closes, dismiss, undo.
  { scroll: '[data-testid="worth-a-look"]' },
  { tap: '[data-testid="worth-a-look"] >> role=button[name="More options"] >> nth=0' },
  { expectVisible: 'role=menuitem[name="Don\'t show this kind again"]' },
  { press: 'Escape' },
  { expectHidden: 'role=menuitem' },
  { tap: '[data-testid="worth-a-look"] >> role=button[name="Dismiss"] >> nth=0' },
  { expectText: '1 hidden' },
  { tap: 'role=button[name="Undo"]' },
  { expectNoText: '1 hidden' },
  { tap: 'role=button[name=/^Show all \\d+$/]' },
  { tap: 'role=button[name="Show fewer"] >> nth=0' },

  // Category: pick one (filters chart and list), then clear it from the list's chip.
  { scroll: '[data-testid="category-share-bar"]' },
  { tap: 'role=list[name="Spending by category"] >> role=button >> nth=1' },
  { expectText: 'Showing ' },
  { expectVisible: '[aria-label="Active filters"]' },
  { screenshot: 'category-picked' },

  // Chart: values on tap / hover, and the bar size switch.
  { scroll: '[data-testid="daily-chart"]' },
  { tap: '[data-testid="daily-chart"] >> [data-bar] >> nth=2' },
  { expectVisible: 'role=tooltip >> visible=true' },
  { screenshot: 'chart-tooltip' },
  { tap: 'role=radio[name="Weeks"]' },
  { expectVisible: 'role=radio[name="Weeks"][checked]' },
  { tap: 'role=radio[name="Days"]' },
  { scroll: '[aria-label="Active filters"]' },
  { tap: '[aria-label="Active filters"] >> role=button >> nth=0' },
  { expectHidden: '[aria-label="Active filters"]' },

  // Recurring: review expands, plan to cancel and undo.
  { scroll: '[data-testid="savings-finder"]' },
  { tap: 'role=button[name="Review Lumen Streaming"]' },
  { expectVisible: '[data-testid="series-review"]' },
  { screenshot: 'series-review' },
  { tap: 'role=button[name="Close Lumen Streaming"]' },
  { expectHidden: '[data-testid="series-review"]' },
  { tap: 'role=button[name="Plan to cancel Lumen Streaming"]' },
  { expectVisible: 'role=button[name="Undo cancel plan Lumen Streaming"]' },
  { expectVisible: '[data-testid="planned-cancel-total"]' },
  { screenshot: 'planned-cancel' },
  { tap: 'role=button[name="Undo cancel plan Lumen Streaming"]' },
  { expectVisible: 'role=button[name="Plan to cancel Lumen Streaming"]' },

  // Insight action: filters the purchases to the two charges and scrolls there.
  { scroll: '[data-testid="worth-a-look"]' },
  { tap: 'role=button[name="See the charges"] >> nth=0' },
  { wait: 600 },
  { expectText: '2 of ' },
  { screenshot: 'insight-filter' },
  { tap: '[aria-label="Active filters"] >> role=button >> nth=0' },

  // Merchant row filters the list; search narrows it; last control on the page is reachable.
  { scroll: 'role=list[name="Top merchants"]' },
  { tap: 'role=list[name="Top merchants"] >> role=button >> nth=0' },
  { wait: 600 },
  { expectVisible: '[aria-label="Active filters"]' },
  { tap: '[aria-label="Active filters"] >> role=button >> nth=0' },
  { fill: ['role=searchbox[name="Search purchases"]', 'transit'] },
  { expectText: 'Metro Transit' },
  { expectNoText: 'Greenfield Market PENDING' },
  { fill: ['role=searchbox[name="Search purchases"]', ''] },
  { scroll: 'bottom' },
  async function lastControlIsReachable({ page }) {
    const more = page.getByRole('button', { name: 'Show more' });
    if ((await more.count()) > 0) await more.first().click();
    const rows = page.getByRole('list', { name: 'Money in' }).locator('li').last();
    await rows.scrollIntoViewIfNeeded();
    const box = await rows.boundingBox();
    const nav = await page.locator('nav').last().boundingBox();
    const viewport = page.viewportSize();
    if (box && nav && viewport && nav.y > viewport.height / 2 && box.y + box.height > nav.y + 1) {
      throw new Error('the last row is under the bottom navigation');
    }
  },
];
// ---- Spending (redesign/spending): end ----

export const ROUTES = [
  {
    name: 'overview',
    path: '/dev/app/overview',
    steps: [
      // Hide amounts is reachable and masks money; then restore.
      { tap: HIDE },
      { expectVisible: SHOW },
      { expectText: '••••' },
      { tap: SHOW },
      { expectVisible: HIDE },
      // Bottom bar (phone) / top nav (desktop) navigates.
      { tap: 'role=button[name="Spending"] >> visible=true' },
      { expectUrl: '/dev/app/spending' },
    ],
  },
  {
    name: 'portfolio',
    path: '/dev/app/portfolio',
    steps: [{ scroll: 'bottom' }, { scroll: 'top' }],
  },
  // ---- Spending (redesign/spending): begin ----
  {
    name: 'spending',
    path: '/dev/app/spending',
    waitFor: '[data-testid="purchases"]',
    steps: SPENDING_STEPS,
  },
  // A backend without /spending/period and /spending/recurring: the page falls back to the summary.
  {
    name: 'spending-legacy',
    path: '/dev/app/spending?scenario=legacy',
    waitFor: '[data-testid="purchases"]',
    steps: [
      { expectHidden: '[data-testid="date-range"]' },
      { expectHidden: '[data-testid="savings-finder"]' },
      { expectHidden: '[data-testid="worth-a-look"]' },
      { expectVisible: '[data-testid="today-total"]' },
      { scroll: '[data-bar]' },
      { tap: '[data-bar] >> nth=5' },
      { expectVisible: 'role=tooltip >> visible=true' },
      { scroll: 'bottom' },
    ],
  },
  { name: 'spending-empty', path: '/dev/app/spending?scenario=empty', waitFor: '[data-testid="spending-empty"]' },
  // ---- Spending (redesign/spending): end ----
  {
    name: 'connections',
    path: '/dev/app/connections',
    steps: [{ scroll: 'bottom' }],
  },
  {
    name: 'chat',
    path: '/dev/app/chat?q=What%20changed%20this%20month%3F',
    steps: [
      // "Ask AI" prefill lands in the composer and leaves the URL.
      async function prefillReachesComposer({ page }) {
        const box = page.getByRole('textbox').first();
        await box.waitFor({ state: 'visible', timeout: 5000 });
        const value = await box.inputValue();
        if (value !== 'What changed this month?') throw new Error(`composer holds "${value}"`);
        if (page.url().includes('q=')) throw new Error('?q= was not removed from the URL');
      },
    ],
  },
  {
    name: 'settings',
    path: '/dev/app/settings',
    steps: [{ scroll: 'bottom' }],
  },
  {
    name: 'components',
    path: '/dev/app/components',
    steps: [
      // Hide amounts masks chart axes too; then restore.
      { tap: HIDE },
      { expectText: 'CA$••••' },
      { expectNoText: 'CA$5,000' },
      { tap: SHOW },
      { expectText: 'CA$5,000' },
      { tap: 'role=radio[name="1Y"]' },
      { expectVisible: 'role=radio[name="1Y"][checked]' },
      { scroll: '[data-tile]' },
      { tap: '[data-tile] >> nth=0' },
      { expectVisible: 'role=tooltip >> visible=true' },
      { screenshot: 'treemap-tooltip' },
      { scroll: '[data-bar]' },
      { tap: '[data-bar] >> nth=1' },
      { expectVisible: 'role=tooltip >> visible=true' },
      { scroll: 'role=button[name="Dismiss"]' },
      { tap: 'role=button[name="More options"] >> nth=0' },
      { expectVisible: 'role=menuitem[name="Don\'t show this kind again"]' },
      { press: 'Escape' },
      { tap: 'role=button[name="Dismiss"] >> nth=0' },
    ],
  },
  { name: 'home', path: '/dev/app/home', steps: [{ scroll: 'bottom' }] },
  { name: 'privacy', path: '/dev/app/privacy' },
  { name: 'login', path: '/dev/app/login' },
  { name: 'signup', path: '/dev/app/signup' },
];
