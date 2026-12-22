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

import { OVERVIEW_ROUTES } from './ui-check.overview.mjs';
import {
  CHAT_EXTRA_ROUTES,
  CHAT_STEPS,
  CONNECTIONS_EXTRA_ROUTES,
  CONNECTIONS_STEPS,
  SETTINGS_EXTRA_ROUTES,
  SETTINGS_STEPS,
} from './ui-check.apppages.mjs';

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
  // Overview: routes and steps live in scripts/ui-check.overview.mjs
  ...OVERVIEW_ROUTES,
  // ---- Holdings page (redesign/holdings) -------------------------------------------------
  {
    name: 'portfolio',
    path: '/dev/app/portfolio',
    waitFor: 'text=Value shown',
    steps: [
      // Hide amounts masks the summary, rows and insight sentences; then restore.
      { tap: HIDE },
      { expectText: 'C$••••' },
      { expectNoText: 'C$175,635' },
      { screenshot: 'amounts-hidden' },
      { tap: SHOW },
      { expectText: 'C$175,635' },
      // Search narrows the list and lands in the URL.
      { fill: ['role=searchbox[name="Search holdings"]', 'bank'] },
      { expectText: 'Showing 1 of 14 holdings' },
      { expectUrl: /[?&]q=bank/ },
      { fill: ['role=searchbox[name="Search holdings"]', ''] },
      { expectHidden: '[data-testid="holdings-count"] >> text=Showing' },
      // Filter chips (behind "Filters" on a phone).
      { tap: 'role=button[name=/^Filters/]', only: 'mobile' },
      { tap: 'role=group[name="Filter by sector"] >> role=button[name=/Technology/]' },
      { expectUrl: /sector=Technology/ },
      { expectText: 'Showing 3 of 14 holdings' },
      { screenshot: 'sector-filter' },
      { tap: 'role=group[name="Filter by quick looks"] >> role=button[name=/Held in 2/]' },
      { expectUrl: /look=multi/ },
      { tap: 'role=button[name="Clear filters"]' },
      { expectHidden: '[data-testid="holdings-count"] >> text=Showing' },
      { tap: 'role=button[name=/^Filters/]', only: 'mobile' },
      // Group by, collapse and expand.
      { tap: 'role=radiogroup[name="Group by"] >> role=radio[name="Sector"]' },
      { expectUrl: /group=sector/ },
      { expectVisible: 'section[data-group="technology"]' },
      { screenshot: 'group-sector' },
      { tap: 'role=radiogroup[name="Group by"] >> role=radio[name="Account"]' },
      { tap: 'role=button[name="Hide Maple Brokerage · TFSA"] >> visible=true' },
      { expectHidden: '[data-group="maple brokerage · tfsa"] >> text=AIDX' },
      { tap: 'role=button[name="Show Maple Brokerage · TFSA"] >> visible=true' },
      { expectVisible: '[data-group="maple brokerage · tfsa"] >> text=AIDX' },
      // Sort: column header on desktop, the select everywhere.
      { click: 'role=columnheader[name=/Gain/] >> role=button >> nth=0', only: 'desktop' },
      { expectUrl: /sort=gain-desc/, only: 'desktop' },
      async function sortSelect({ page, expect }) {
        await page.getByLabel('Sort').selectOption('symbol-asc');
        await expect.url(/sort=symbol-asc/);
        await page.getByLabel('Sort').selectOption('value-desc');
      },
      // Views.
      { tap: 'role=radiogroup[name="View"] >> role=radio[name="Tiles"]' },
      { expectUrl: /view=tiles/ },
      { screenshot: 'tiles' },
      { tap: 'role=radiogroup[name="View"] >> role=radio[name="Map"]' },
      { expectVisible: '[data-tile]' },
      { scroll: '[data-tile]' },
      { tap: '[data-tile] >> nth=0' },
      { expectVisible: 'role=tooltip >> visible=true' },
      { expectVisible: 'section[aria-label="Holdings map"] >> role=button[name=/^Edit /]' },
      { screenshot: 'map' },
      { tap: 'role=radiogroup[name="Colour by"] >> role=radio[name="Sector"]' },
      { screenshot: 'map-sector' },
      { tap: 'role=radiogroup[name="View"] >> role=radio[name="Table"]' },
      // Insight card: menu opens and closes, dismiss removes the card.
      { scroll: 'role=button[name="Dismiss"]' },
      { tap: 'role=button[name="More options"] >> nth=0' },
      { expectVisible: 'role=menuitem[name="Don\'t show this kind again"]' },
      { press: 'Escape' },
      { expectText: 'You hold NWT in 2 accounts' },
      { tap: 'role=button[name="Dismiss"] >> nth=0' },
      { expectNoText: 'You hold NWT in 2 accounts' },
      // Insight action filters the list.
      { tap: 'role=button[name="Show these"] >> nth=0' },
      { expectUrl: /look=down10/ },
      { tap: 'role=button[name="Clear filters"]' },
      { expectHidden: '[data-testid="holdings-count"] >> text=Showing' },
      // Add and edit dialogs open, fit and close.
      { scroll: 'top' },
      { tap: 'role=button[name="Add Holding"]' },
      { expectVisible: 'role=dialog[name="Add New Holding"]' },
      async function dialogFitsAndLocksPage({ page }) {
        const result = await page.evaluate(() => {
          const box = document.querySelector('[role="dialog"]').getBoundingClientRect();
          return {
            fits: box.left >= 0 && box.right <= window.innerWidth && box.top >= 0 && box.bottom <= window.innerHeight,
            locked: getComputedStyle(document.body).overflow === 'hidden',
          };
        });
        if (!result.fits) throw new Error('the holding dialog does not fit the viewport');
        if (!result.locked) throw new Error('the page behind the dialog can still scroll');
      },
      { screenshot: 'add-dialog' },
      { press: 'Escape' },
      { expectHidden: 'role=dialog' },
      { scroll: 'role=button[name="Edit AIDX"]' },
      { tap: 'role=button[name="Edit AIDX"]' },
      { expectVisible: 'role=dialog[name="Edit Holding"]' },
      { tap: 'role=dialog >> role=button[name="Close"]' },
      { expectHidden: 'role=dialog' },
      // Bottom of the page: the last control is reachable (above the phone's bottom bar) and works.
      { scroll: 'bottom' },
      async function lastControlWorks({ page, viewport, expect }) {
        const last = page.locator('section[aria-label^="Sector mix"] button').last();
        await last.scrollIntoViewIfNeeded();
        if (viewport.mobile) await last.tap();
        else await last.click();
        await expect.url(/sector=/);
      },
      { expectText: /Showing \d+ of 14 holdings/ },
    ],
  },
  // ---- Spending (redesign/spending): begin ----
  {
    // Deep link from another page: known values filter, unknown ones are ignored.
    name: 'portfolio-deeplink',
    path: '/dev/app/portfolio?sector=technology&currency=usd&type=nope&account=Nowhere%20Bank',
    waitFor: 'text=Value shown',
    steps: [
      { expectText: 'Showing 2 of 14 holdings' },
      { expectNoText: 'No holdings match' },
      { tap: 'role=button[name=/^Filters · 2/]', only: 'mobile' },
      { expectVisible: 'role=button[name=/Technology/][pressed]' },
      { expectVisible: 'role=button[name=/^USD/][pressed]' },
    ],
  },
  {
    // Only the fields GET /portfolio sends today: no sector or asset type controls.
    name: 'portfolio-plain',
    path: '/dev/app/portfolio?scenario=plain',
    waitFor: 'text=Value shown',
    steps: [
      { expectHidden: 'role=radio[name="Sector"]' },
      { expectHidden: 'role=radio[name="Type"]' },
      { expectText: 'Currency mix' },
      { tap: 'role=radiogroup[name="View"] >> role=radio[name="Map"]' },
      { expectVisible: '[data-tile]' },
      { scroll: 'bottom' },
    ],
  },
  {
    name: 'portfolio-empty',
    path: '/dev/app/portfolio?scenario=empty',
    waitFor: 'text=No holdings yet',
    steps: [{ tap: 'role=button[name="Add your first holding"]' }, { expectVisible: 'role=dialog' }, { press: 'Escape' }],
  },
  // ---- end Holdings page ----------------------------------------------------------------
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
    steps: CONNECTIONS_STEPS,
  },
  ...CONNECTIONS_EXTRA_ROUTES,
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
      ...CHAT_STEPS,
    ],
  },
  ...CHAT_EXTRA_ROUTES,
  {
    name: 'settings',
    path: '/dev/app/settings?scenario=muted',
    steps: SETTINGS_STEPS,
  },
  ...SETTINGS_EXTRA_ROUTES,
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
