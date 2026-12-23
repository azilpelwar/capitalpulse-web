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
import { HOLDINGS_REVIEW_ROUTES } from './ui-check.holdings.mjs';
import {
  ASK_AI_ROUTE,
  ASK_AI_SPENDING_ROUTE,
  ASK_AI_CHART_ROUTES,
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

/** The window is at the top of the page (after a route change). */
async function expectScrolledToTop({ page }) {
  await page.waitForTimeout(150);
  const y = await page.evaluate(() => window.scrollY);
  if (y > 2) throw new Error(`new page opened ${Math.round(y)}px down instead of at the top (${page.url()})`);
}

const HIDE = 'role=button[name="Hide amounts"] >> visible=true';
const SHOW = 'role=button[name="Show amounts"] >> visible=true';

// ---- Spending (redesign/spending): begin ----
const isoDay = (daysAgo) => new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10);


/** Text of a chart's read-out row, on one line. */
async function readoutText(page, chart) {
  return (await page.locator(`${chart} >> [data-testid="chart-readout"]`).innerText()).replace(/\s+/g, ' ').trim();
}

/**
 * Desktop: move a real mouse across the plot and expect the read-out to name a
 * different day at each stop, then to go back to the summary when the mouse
 * leaves. Phone: a tap selects a day, a sideways drag moves it, and it stays.
 */
function chartReadoutFollowsPointer(chart) {
  return async function chartReadoutFollowsPointer({ page, viewport }) {
    const canvas = page.locator(`${chart} >> [data-chart-canvas]`);
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    if (!box) throw new Error('the chart canvas is not on screen');
    const idle = await readoutText(page, chart);
    const y = box.y + box.height / 2;
    const at = (share) => box.x + box.width * share;
    const settle = () => page.waitForTimeout(120);

    if (!viewport.mobile) {
      await page.mouse.move(at(0.15), y, { steps: 5 });
      await settle();
      const first = await readoutText(page, chart);
      await page.mouse.move(at(0.6), y, { steps: 8 });
      await settle();
      const second = await readoutText(page, chart);
      if (first === idle) throw new Error(`hovering the chart did not change the read-out: "${idle}"`);
      if (second === first) throw new Error(`moving the mouse along the chart did not change the read-out: "${first}"`);
      if (!/\d/.test(second)) throw new Error(`the read-out has no figures: "${second}"`);
      // Leave the plot: the summary of the whole range comes back.
      await page.mouse.move(box.x + box.width / 2, box.y - 150, { steps: 4 });
      await settle();
      const after = await readoutText(page, chart);
      if (after !== idle) throw new Error(`the read-out did not return to the summary after the mouse left: "${after}"`);
      // Hover again for the screenshot that follows.
      await page.mouse.move(at(0.6), y, { steps: 4 });
      await settle();
      return;
    }

    await page.touchscreen.tap(at(0.2), y);
    await settle();
    const tapped = await readoutText(page, chart);
    if (tapped === idle) throw new Error(`tapping the chart did not change the read-out: "${idle}"`);
    // Drag sideways with a finger held down.
    const client = await page.context().newCDPSession(page);
    const touch = (type, x) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(x), y: Math.round(y) }],
      });
    await touch('touchStart', at(0.2));
    for (const share of [0.3, 0.4, 0.5, 0.6]) await touch('touchMove', at(share));
    await settle();
    const dragged = await readoutText(page, chart);
    await touch('touchEnd', at(0.6));
    await settle();
    const lifted = await readoutText(page, chart);
    await client.detach();
    if (dragged === tapped) throw new Error(`dragging along the chart did not change the read-out: "${tapped}"`);
    if (lifted !== dragged) throw new Error(`the read-out changed when the finger lifted: "${dragged}" -> "${lifted}"`);
  };
}

/** Arrow keys on the focused chart walk the days; Escape returns to the summary. */
function chartReadoutFollowsKeyboard(chart) {
  return async function chartReadoutFollowsKeyboard({ page }) {
    const group = page.locator(`${chart} >> [aria-roledescription="chart"]`);
    await group.focus();
    await page.keyboard.press('Escape');
    const idle = await readoutText(page, chart);
    await page.keyboard.press('Home');
    const first = await readoutText(page, chart);
    await page.keyboard.press('ArrowRight');
    const second = await readoutText(page, chart);
    if (first === idle || second === first) {
      throw new Error(`arrow keys did not move the read-out: "${idle}" / "${first}" / "${second}"`);
    }
    const announced = (await page.locator(`${chart} >> [data-testid="chart-announcement"]`).textContent()) ?? '';
    if (!announced.trim()) throw new Error('the keyboard selection was not announced');
    await page.keyboard.press('Escape');
    if ((await readoutText(page, chart)) !== idle) throw new Error('Escape did not clear the chart selection');
    await group.blur();
  };
}

/**
 * Recurring table: every header label sits over its column in every row
 * (right edges for the right-aligned amounts and actions, left edges for the
 * rest), at 1280 and on wider screens.
 */
async function recurringColumnsLineUp({ page, viewport, shot }) {
  if (viewport.mobile) return;
  const original = page.viewportSize();
  const RIGHT = ['month', 'year', 'action'];
  try {
    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: original?.height ?? 800 });
      await page.locator('[data-testid="savings-finder"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      const problems = await page.evaluate((rightAligned) => {
        const table = document.querySelector('[data-testid="recurring-table"]');
        const header = table?.querySelector('[data-testid="recurring-header"]');
        if (!table || !header) return ['the recurring table is missing'];
        const found = [];
        const rows = [...table.querySelectorAll('li[data-testid^="series-"]')];
        for (const label of header.querySelectorAll('[data-col]')) {
          const col = label.getAttribute('data-col');
          const side = rightAligned.includes(col) ? 'right' : 'left';
          const want = label.getBoundingClientRect()[side];
          for (const row of rows) {
            const cell = row.querySelector(`[data-col="${col}"]`);
            if (!cell) continue;
            const got = cell.getBoundingClientRect()[side];
            if (Math.abs(got - want) > 1) {
              found.push(`${col}: header ${side} ${want.toFixed(1)} but ${got.toFixed(1)} in "${row.textContent.slice(0, 24)}"`);
              break;
            }
          }
        }
        // A cell must not run into the next one.
        for (const row of rows) {
          const cells = [...row.querySelectorAll('[data-col]')].map((c) => c.getBoundingClientRect());
          for (let i = 1; i < cells.length; i += 1) {
            if (cells[i].left < cells[i - 1].right - 0.5) found.push(`cells overlap in "${row.textContent.slice(0, 24)}"`);
          }
        }
        return found;
      }, RIGHT);
      if (problems.length > 0) throw new Error(`recurring columns out of line at ${width}px: ${problems.slice(0, 4).join('; ')}`);
      if (width !== 1280) await shot(`recurring-${width}`);
    }
  } finally {
    if (original) await page.setViewportSize(original);
  }
}

/** Holdings: the Group by select on the toolbar line. */
function groupBy(label) {
  return async function groupBySelect({ page }) {
    await page.getByLabel('Group by').selectOption({ label });
  };
}

/** Holdings: open the Breakdown and insights panel where it is folded away (under 1280px). */
async function openSidePanel({ page, viewport }) {
  const toggle = page.locator('button[aria-controls="holdings-side"]');
  if (!(await toggle.isVisible())) return;
  if ((await toggle.getAttribute('aria-expanded')) === 'true') return;
  if (viewport.mobile) await toggle.tap();
  else await toggle.click();
}

const TAB = (name) => `role=radiogroup[name="Spending sections"] >> role=radio[name=/${name}/]`;
const PURCHASES = '[data-testid="purchases"]';

/** The purchase list shows a page, never everything; its pager moves through the rest. */
async function purchasesComeInPages({ page }) {
  const rows = page.locator('[data-testid="purchases"] [data-testid="purchase-card"]');
  const first = await rows.count();
  if (first === 0 || first > 25) throw new Error(`the first page lists ${first} purchases, expected 1 to 25`);
  const text = (await page.locator(PURCHASES).innerText()).replace(/\s+/g, ' ');
  const match = text.match(/Showing 1 to (\d+) of (\d+)/);
  if (!match) throw new Error('the purchases have no "Showing 1 to N of M" line');
  if (Number(match[2]) > 25 && Number(match[1]) !== 25) throw new Error(`page one ends at ${match[1]} of ${match[2]}`);
}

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
  { expectVisible: '[data-testid="left-over"]' },

  // One chart in the hero. The running total leads, with the crosshair and read-out.
  { scroll: '[data-testid="running-total"]' },
  chartReadoutFollowsPointer('[data-testid="running-total"]'),
  { screenshot: 'running-total-readout' },

  // The purchases come before everything but the hero, a page at a time.
  async function purchasesAreNearTheTop({ page, viewport }) {
    const box = await page.locator(PURCHASES).boundingBox();
    const y = (box?.y ?? Infinity) + (await page.evaluate(() => window.scrollY));
    const limit = viewport.mobile ? 1500 : 800;
    if (!(y < limit)) throw new Error(`the purchases start at ${Math.round(y)}px, expected above ${limit}px`);
  },
  purchasesComeInPages,
  { scroll: `${PURCHASES} >> role=button[name="Next page"]` },
  { tap: `${PURCHASES} >> role=button[name="Next page"]` },
  { expectText: /Showing 26 to \d+ of \d+/ },

  // Chips: one card, pending only, larger purchases.
  { scroll: '[data-testid="purchase-chips"]' },
  { expectVisible: '[data-testid="purchase-chips"] >> [data-logo="image"]' },
  { expectVisible: '[data-testid="purchase-chips"] >> [data-logo="initial"]' },
  { tap: '[data-testid="purchase-chips"] >> role=button[name=/^Pending/]' },
  { expectText: /\d+ of \d+ purchases/ },
  { screenshot: 'pending-only' },
  { tap: '[data-testid="purchase-chips"] >> role=button[name=/^Pending/]' },
  { tap: '[data-testid="purchase-chips"] >> role=button[name=/^Over /]' },
  { expectVisible: '[data-testid="purchase-chips"] >> role=button[name=/^Over /][pressed]' },
  { tap: '[data-testid="purchase-chips"] >> role=button[name=/^Over /]' },
  { tap: '[data-testid="purchase-chips"] >> role=button[name=/Juniper/]' },
  { expectNoText: 'Greenfield Market PENDING' },
  { tap: '[data-testid="purchase-chips"] >> role=button[name="All cards"]' },

  // Insights in the side rail: three, the rest behind Show all; menu, dismiss, undo.
  { scroll: '[data-testid="worth-a-look"]' },
  { expectText: /3 of \d+/ },
  { tap: '[data-testid="worth-a-look"] >> role=button[name="More options"] >> nth=0' },
  { expectVisible: 'role=menuitem[name="Don\'t show this kind again"]' },
  { press: 'Escape' },
  { expectHidden: 'role=menuitem' },
  { tap: '[data-testid="worth-a-look"] >> role=button[name="Dismiss"] >> nth=0' },
  { expectText: '1 hidden' },
  { tap: 'role=button[name="Undo"]' },
  { expectNoText: '1 hidden' },
  { tap: '[data-testid="worth-a-look"] >> role=button[name="Show all"]' },
  { tap: '[data-testid="worth-a-look"] >> role=button[name="Show fewer"]' },

  // Category: a ring and the top five; picking one opens it above its purchases.
  { scroll: '[data-testid="category-ring"]' },
  async function categoriesAreCapped({ page }) {
    const rows = await page.getByRole('list', { name: 'Spending by category' }).locator('li').count();
    if (rows > 5) throw new Error(`By category lists ${rows} rows before "+N more"`);
  },
  { tap: 'role=list[name="Spending by category"] >> role=button >> nth=1' },
  { expectVisible: '[data-testid="category-detail"]' },
  { expectVisible: '[data-testid="category-months"]' },
  { expectVisible: '[data-testid="category-average-line"]' },
  { expectVisible: '[aria-label="Active filters"]' },
  { scroll: '[data-testid="category-detail"]' },
  { screenshot: 'category-opened' },
  // Inside it: a merchant narrows the purchases further.
  { tap: '[data-testid="category-detail"] >> role=group >> role=button >> nth=0' },
  { expectVisible: '[data-testid="category-detail"] >> role=group >> role=button[pressed]' },
  { tap: '[data-testid="category-detail"] >> role=group >> role=button >> nth=0' },

  // The other face of the chart: day by day, for the opened category. Mouse, touch and arrow keys.
  { scroll: 'role=radiogroup[name="Chart"]' },
  { tap: 'role=radio[name="Day by day"]' },
  { scroll: '[data-testid="daily-chart"]' },
  { expectText: 'Showing ' },
  chartReadoutFollowsPointer('[data-testid="daily-chart"]'),
  { screenshot: 'chart-readout' },
  chartReadoutFollowsKeyboard('[data-testid="daily-chart"]'),
  { tap: 'role=radio[name="Weeks"]' },
  { expectVisible: 'role=radio[name="Weeks"][checked]' },
  { tap: 'role=radio[name="Days"]' },
  { tap: 'role=radio[name="Running total"]' },
  { scroll: '[data-testid="category-detail"]' },
  { tap: '[data-testid="category-detail"] >> role=button[name="Clear"]' },
  { expectHidden: '[data-testid="category-detail"]' },
  { expectHidden: '[aria-label="Active filters"]' },

  // Insight action: filters the purchases to the two charges and scrolls there.
  { scroll: '[data-testid="worth-a-look"]' },
  { tap: 'role=button[name="See the charges"] >> nth=0' },
  { wait: 600 },
  { expectText: '2 of ' },
  { screenshot: 'insight-filter' },
  { tap: '[aria-label="Active filters"] >> role=button >> nth=0' },

  // Search narrows the list.
  { fill: ['role=searchbox[name="Search purchases"]', 'transit'] },
  { expectText: 'Metro Transit' },
  { expectNoText: 'Greenfield Market PENDING' },
  { fill: ['role=searchbox[name="Search purchases"]', ''] },

  // Banks and card issuers carry their logo wherever a card or account is named.
  { expectVisible: 'role=list[name="Data sources"] >> [data-logo="image"]' },
  { scroll: PURCHASES },
  async function purchaseRowsShowTheCardLogoInsideTheRow({ page }) {
    const cards = page.locator('[data-testid="purchase-card"]');
    if ((await cards.count()) === 0) throw new Error('no purchase row names its card');
    if ((await page.locator('[data-testid="purchase-card"] [data-logo="image"]').count()) === 0) {
      throw new Error('no purchase row shows a bank logo');
    }
    const viewport = page.viewportSize();
    const box = await cards.first().boundingBox();
    if (box && viewport && box.x + box.width > viewport.width + 1) throw new Error('the card label runs off the screen');
  },

  // Coming up: three, then the Recurring tab.
  { scroll: '[data-testid="coming-up"]' },
  async function comingUpIsCapped({ page }) {
    const rows = await page.locator('[data-testid="coming-up"] li').count();
    if (rows > 3) throw new Error(`Coming up lists ${rows} charges before "+N more"`);
  },
  { tap: '[data-testid="coming-up"] >> role=button[name="See all recurring"]' },
  { expectVisible: `${TAB('Recurring')}[checked]` },

  // Recurring tab: header labels over their columns (desktop, also 1440 and 1920 wide), long names stay inside.
  { scroll: '[data-testid="savings-finder"]' },
  recurringColumnsLineUp,
  { expectText: 'Based on 2 charges' },
  // A restaurant visited twice was taken for a yearly subscription: say so, it leaves the list and can come back.
  { tap: 'role=button[name="Review Saffron Garden Kitchen"]' },
  { expectVisible: '[data-testid="series-review"]' },
  { tap: 'role=button[name="Not a subscription: hide Saffron Garden Kitchen"]' },
  { expectHidden: 'role=button[name="Review Saffron Garden Kitchen"]' },
  { expectText: '1 hidden as not a subscription' },
  { screenshot: 'not-a-subscription' },
  { tap: 'role=button[name="Show Saffron Garden Kitchen again"]' },
  { expectVisible: 'role=button[name="Review Saffron Garden Kitchen"]' },
  { expectHidden: '[data-testid="hidden-series"]' },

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
  { scroll: 'bottom' },

  // To review tab: matches, money in, not counted; the last row clears the bottom bar.
  { scroll: 'role=radiogroup[name="Spending sections"]' },
  { tap: TAB('To review') },
  { expectVisible: '[data-testid="money-in"]' },
  { screenshot: 'to-review' },
  { scroll: 'bottom' },
  async function lastControlIsReachable({ page }) {
    const rows = page.locator('[data-testid="left-out"]').locator('li, label').last();
    await rows.scrollIntoViewIfNeeded();
    const box = await rows.boundingBox();
    const nav = await page.locator('nav').last().boundingBox();
    const viewport = page.viewportSize();
    if (box && nav && viewport && nav.y > viewport.height / 2 && box.y + box.height > nav.y + 1) {
      throw new Error('the last row is under the bottom navigation');
    }
  },
  { scroll: 'role=radiogroup[name="Spending sections"]' },
  { tap: TAB('Activity') },
  { expectVisible: PURCHASES },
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
      // Filter chips sit behind "Filters" at every width; the quick looks stay in view.
      { expectVisible: 'role=group[name="Filter by quick looks"]' },
      { tap: 'role=button[name=/^Filters/]' },
      { tap: 'role=group[name="Filter by sector"] >> role=button[name=/Technology/]' },
      { expectUrl: /sector=Technology/ },
      { expectText: 'Showing 3 of 14 holdings' },
      { screenshot: 'sector-filter' },
      { tap: 'role=group[name="Filter by quick looks"] >> role=button[name=/Held in 2/]' },
      { expectUrl: /look=multi/ },
      { tap: 'role=button[name="Clear filters"]' },
      { expectHidden: '[data-testid="holdings-count"] >> text=Showing' },
      { tap: 'role=button[name=/^Filters/]' },
      // Group by (a select on the toolbar line), collapse and expand.
      groupBy('Sector'),
      { expectUrl: /group=sector/ },
      { expectVisible: '[data-group="technology"]' },
      { screenshot: 'group-sector' },
      groupBy('Account'),
      // One column header for the whole list, and each account says when it was last updated.
      async function oneColumnHeader({ page, viewport }) {
        if (viewport.mobile) return;
        const headers = await page.locator('[data-testid="holdings-column-header"]:visible').count();
        if (headers > 1) throw new Error(`${headers} column headers are on screen, expected one`);
      },
      { expectVisible: '[data-testid="group-updated"] >> nth=0' },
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
      // The side panel is beside the list on a wide screen and behind one toggle below that.
      openSidePanel,
      { scroll: 'role=button[name="Dismiss"] >> nth=0' },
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
        const last = page.locator('section[aria-label="Breakdown"] li button').last();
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
      // A link that arrives with filters opens the chip rows.
      { expectVisible: 'role=button[name=/^Filters · 2/][expanded]' },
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
      async function noSectorOrTypeGrouping({ page }) {
        const options = await page.getByLabel('Group by').locator('option').allTextContents();
        if (options.some((option) => /^(Sector|Type)$/.test(option.trim()))) throw new Error(`Group by offers ${options.join(', ')}`);
      },
      openSidePanel,
      { expectVisible: 'role=region[name="Breakdown"]' },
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
  // Holdings review fixes (many holdings, wide numbers, pages, price lines): scripts/ui-check.holdings.mjs
  ...HOLDINGS_REVIEW_ROUTES,
  // ---- end Holdings page ----------------------------------------------------------------
  {
    name: 'spending',
    path: '/dev/app/spending',
    waitFor: '[data-testid="purchases"]',
    steps: SPENDING_STEPS,
  },
  {
    name: 'spending-matches',
    path: '/dev/app/spending',
    waitFor: '[data-testid="purchases"]',
    steps: [
      { tap: TAB('To review') },
      { scroll: '[data-testid="matches"]' },
      { tap: 'text=/Matched automatically or by you/' },
      { expectVisible: 'role=button[name="Undo match for SAMPLE TRANSIT FARE"]' },
      { tap: 'role=button[name="Yes, match TRASPASO A AHORRO"]' },
      { expectHidden: '[data-testid="matches"] >> role=alert' },
      { scroll: '[data-testid="left-out"]' },
      { expectVisible: 'role=checkbox[name="Count payments to people as spending"]' },
    ],
  },
  // A backend without /spending/period and /spending/recurring: the page falls back to the summary.
  {
    name: 'spending-legacy',
    path: '/dev/app/spending?scenario=legacy',
    waitFor: '[data-testid="purchases"]',
    steps: [
      { expectHidden: '[data-testid="date-range"]' },
      { expectHidden: TAB('Recurring') },
      { expectHidden: '[data-testid="coming-up"]' },
      { expectHidden: '[data-testid="worth-a-look"]' },
      { expectVisible: '[data-testid="today-total"]' },
      { scroll: '[data-testid="daily-chart"]' },
      chartReadoutFollowsPointer('[data-testid="daily-chart"]'),
      { scroll: 'bottom' },
    ],
  },
  {
    // "Not a subscription" is saved with the dismissed insights: Settings > Restore dismissed insights brings it back.
    name: 'spending-not-subscription',
    path: '/dev/app/spending',
    waitFor: '[data-testid="purchases"]',
    steps: [
      { tap: TAB('Recurring') },
      { scroll: '[data-testid="savings-finder"]' },
      { tap: 'role=button[name="Review Saffron Garden Kitchen"]' },
      { tap: 'role=button[name="Not a subscription: hide Saffron Garden Kitchen"]' },
      { expectText: '1 hidden as not a subscription' },
      { tap: 'role=button[name="Settings"] >> visible=true' },
      { expectUrl: '/dev/app/settings' },
      { scroll: 'role=button[name="Restore dismissed insights"]' },
      { tap: 'role=button[name="Restore dismissed insights"]' },
      { expectText: 'Restored 1 insight.' },
      { tap: 'role=button[name="Spending"] >> visible=true' },
      { expectUrl: '/dev/app/spending' },
      { tap: TAB('Recurring') },
      { scroll: '[data-testid="savings-finder"]' },
      { expectVisible: 'role=button[name="Review Saffron Garden Kitchen"]' },
      { expectHidden: '[data-testid="hidden-series"]' },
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
  ASK_AI_ROUTE,
  ASK_AI_SPENDING_ROUTE,
  ...ASK_AI_CHART_ROUTES,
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
  // ---- Public pages (home, privacy, sign-in, sign-up) -------------------------------------
  {
    name: 'home',
    path: '/dev/app/home',
    steps: [
      { expectNoText: 'Plaid' },
      { expectVisible: 'role=region[name="Connects to"]' },
      { expectNoText: /sample (data|figures)/i },
      // "Connects to": real logos from the public list, capped, with the name beside each.
      async function connectsToShowsLogos({ page, viewport }) {
        const row = page.getByRole('region', { name: 'Connects to' });
        await row.locator('img').first().waitFor({ state: 'visible', timeout: 5000 });
        const state = await row.evaluate((node) => ({
          items: node.querySelectorAll('li').length,
          images: Array.from(node.querySelectorAll('img')).map((img) => ({
            ok: img.complete && img.naturalWidth > 0,
            alt: img.getAttribute('alt'),
          })),
          initials: node.querySelectorAll('[data-logo="initial"]').length,
          rows: new Set(
            Array.from(node.querySelectorAll('li'))
              .map((li) => li.getBoundingClientRect())
              .filter((box) => box.bottom <= node.querySelector('ul').getBoundingClientRect().bottom + 1)
              .map((box) => Math.round(box.top)),
          ).size,
          shown: Array.from(node.querySelectorAll('li')).filter(
            (li) => li.getBoundingClientRect().bottom <= node.querySelector('ul').getBoundingClientRect().bottom + 1,
          ).length,
          cut: Array.from(node.querySelectorAll('li')).filter((li) => {
            const box = li.getBoundingClientRect();
            const list = node.querySelector('ul').getBoundingClientRect();
            const inside = box.bottom <= list.bottom + 1;
            const outside = box.top >= list.bottom - 1;
            return (!inside && !outside) || box.left < list.left - 1 || box.right > list.right + 1;
          }).length,
        }));
        if (state.items !== 6) throw new Error(`"Connects to" lists ${state.items} institutions, expected the cap of 6`);
        if (state.images.length === 0 || state.images.some((img) => !img.ok || img.alt !== '')) {
          throw new Error(`"Connects to" logos did not load as decorative images: ${JSON.stringify(state.images)}`);
        }
        // The fixture has rows without a usable logo: they keep the initial.
        if (state.images.length + state.initials !== state.items) throw new Error('an institution has no tile');
        if (state.cut > 0) throw new Error(`${state.cut} institutions are cut off by the row`);
        if (viewport.mobile ? state.shown !== state.items : state.rows !== 1 || state.shown < 4) {
          throw new Error(`"Connects to" layout is off: ${state.shown} shown on ${state.rows} row(s)`);
        }
      },
      { expectText: 'and thousands more' },
      { screenshot: 'connects-to' },
      // Product cards are the real charts: a treemap tile and a bar open their tooltip on tap.
      { scroll: 'text=See what moves your money' },
      { tap: '[data-tile] >> nth=0' },
      { expectVisible: 'role=tooltip >> visible=true' },
      { screenshot: 'product-cards' },
      { press: 'Escape' },
      { scroll: 'text=Family wealth view' },
      { expectText: 'COMING SOON' },
      // FAQ accordion opens and closes.
      { scroll: 'role=button[name="Which brokers do you support?"]' },
      { tap: 'role=button[name="Which brokers do you support?"]' },
      { expectVisible: 'role=button[name="Which brokers do you support?"][expanded]' },
      { expectText: 'secure, read-only connections' },
      { screenshot: 'faq-open' },
      { tap: 'role=button[name="Which brokers do you support?"]' },
      { expectNoText: 'Search for yours when you connect an account' },
      // Footer: note, credit and links, reachable at the very bottom.
      { scroll: 'bottom' },
      { expectText: 'trademarks of their owners' },
      { expectVisible: 'role=link[name="Logos provided by Logo.dev"]' },
      { screenshot: 'footer' },
      // A link tapped at the bottom of a page opens the next page at its top; back returns to the footer.
      { tap: 'role=contentinfo >> role=link[name="Privacy"]' },
      { expectUrl: '/dev/app/privacy' },
      { expectVisible: 'role=heading[level=1][name="Privacy Policy"]' },
      expectScrolledToTop,
      { screenshot: 'privacy-from-footer' },
      async function backReturnsToTheFooter({ page }) {
        await page.goBack();
        await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).waitFor({ state: 'visible' });
        await page.waitForFunction(() => window.scrollY > 500, null, { timeout: 3000 }).catch(() => {
          throw new Error('back did not return to where the homepage was left (still at the top)');
        });
      },
      { scroll: 'bottom' },
      { tap: 'role=contentinfo >> role=link[name="Sign in"]' },
      { expectUrl: '/dev/app/login' },
      expectScrolledToTop,
      // Sign-in footer to Privacy, then a section link there still goes to its section.
      { scroll: 'bottom' },
      { tap: 'role=link[name="Privacy Policy"]' },
      { expectUrl: '/dev/app/privacy' },
      expectScrolledToTop,
    ],
  },
  // "Connects to" without the public list (empty, or a backend that does not have it yet): built-in names, same row.
  ...['empty', 'no-public'].map((scenario) => ({
    name: `home-connects-${scenario}`,
    path: `/dev/app/home?scenario=${scenario}`,
    steps: [
      { wait: 400 },
      async function connectsToFallsBack({ page }) {
        const row = page.getByRole('region', { name: 'Connects to' });
        const state = await row.evaluate((node) => ({
          images: node.querySelectorAll('img').length,
          initials: node.querySelectorAll('[data-logo="initial"]').length,
        }));
        if (state.images !== 0 || state.initials === 0) {
          throw new Error(`fallback row expected initials only, got ${JSON.stringify(state)}`);
        }
      },
      { expectText: 'and thousands more' },
      { screenshot: 'connects-to' },
    ],
  })),
  {
    name: 'privacy',
    path: '/dev/app/privacy',
    steps: [
      { expectText: 'The short version' },
      { expectText: 'Last updated: December 21, 2026' },
      // Phone: the compact jump list opens, jumps and closes itself.
      { tap: 'summary:has-text("On this page")', only: 'mobile' },
      { expectVisible: 'details[open] >> role=link[name="Connecting accounts with Plaid"]', only: 'mobile' },
      { screenshot: 'jump-list-open', only: 'mobile' },
      { tap: 'details >> role=link[name="Connecting accounts with Plaid"]', only: 'mobile' },
      { expectHidden: 'details[open]', only: 'mobile' },
      // Desktop: the sticky nav jumps and marks where you are.
      { click: 'role=navigation[name="On this page"] >> role=link[name="Connecting accounts with Plaid"]', only: 'desktop' },
      { expectUrl: '#plaid' },
      async function sectionIsInView({ page }) {
        // The desktop jump scrolls smoothly, so give it time to arrive.
        let top = Infinity;
        for (let attempt = 0; attempt < 30; attempt += 1) {
          top = await page.locator('section#plaid').evaluate((node) => node.getBoundingClientRect().top);
          if (top >= -4 && top <= 200) return;
          await page.waitForTimeout(100);
        }
        throw new Error(`#plaid is ${Math.round(top)}px from the top after the jump`);
      },
      {
        expectVisible: 'role=navigation[name="On this page"] >> a[aria-current="location"]:has-text("Connecting accounts with Plaid")',
        only: 'desktop',
      },
      { screenshot: 'jumped' },
      { scroll: 'bottom' },
      { expectVisible: 'role=link[name="privacy@capitalpulse.app"]' },
      { tap: 'role=link[name="Back to home"]' },
      { expectUrl: '/dev/app' },
    ],
  },
  // Links low on a signed-in page (Settings > Data and privacy) open the next page at its top.
  {
    name: 'settings-links',
    path: '/dev/app/settings',
    steps: [
      { scroll: 'role=link[name="Privacy Policy"]' },
      { tap: 'role=link[name="Privacy Policy"]' },
      { expectUrl: '/dev/app/privacy' },
      expectScrolledToTop,
      async function back({ page }) {
        await page.goBack();
        await page.getByRole('link', { name: 'Privacy Policy' }).waitFor({ state: 'visible' });
      },
      { scroll: 'p:has-text("To remove one source") >> role=link[name="Connections"]' },
      { tap: 'p:has-text("To remove one source") >> role=link[name="Connections"]' },
      { expectUrl: '/dev/app/connections' },
      expectScrolledToTop,
    ],
  },
  ...['login', 'signup'].map((name) => ({
    name,
    path: `/dev/app/${name}`,
    steps: [
      // The form is usable straight away: it sits in the first screen, above the previews.
      async function formIsInFirstScreen({ page, viewport }) {
        const box = await page.getByText('form (Clerk) renders here').boundingBox();
        if (!box) throw new Error('form placeholder not found');
        if (box.y + box.height > viewport.height) {
          throw new Error(`form ends at ${Math.round(box.y + box.height)}px, below the ${viewport.height}px screen`);
        }
      },
      { expectNoText: /sample (data|figures)/i },
      async function connectsToShowsLogos({ page }) {
        const tiles = page.locator('aside [data-logo="image"] img');
        await tiles.first().waitFor({ state: 'attached', timeout: 5000 });
        const broken = await tiles.evaluateAll((imgs) => imgs.filter((img) => !(img.complete && img.naturalWidth > 0)).length);
        if (broken > 0) throw new Error(`${broken} "Connects to" logos did not load`);
      },
      // Carousel: next, previous, dots, arrow keys; each shows its own caption.
      { scroll: 'role=button[name="Next preview"]' },
      { expectText: 'One net worth, in your currency' },
      { tap: 'role=button[name="Next preview"]' },
      { expectText: 'See what moves your money' },
      { tap: '[data-tile] >> nth=0' },
      { expectVisible: 'role=tooltip >> visible=true' },
      { screenshot: 'slide-holdings' },
      { tap: 'role=button[name="Next preview"]' },
      { expectText: 'Spending, with what a statement hides' },
      { screenshot: 'slide-spending' },
      { tap: 'role=button[name^="Show preview 4 of 4"]' },
      { expectText: 'Ask your portfolio anything' },
      { screenshot: 'slide-chat' },
      { press: 'ArrowRight' },
      { expectText: 'One net worth, in your currency' },
      { press: 'ArrowLeft' },
      { expectText: 'Ask your portfolio anything' },
      { tap: 'role=button[name="Previous preview"]' },
      { expectText: 'Spending, with what a statement hides' },
      // Phone: a sideways swipe on the slide moves on.
      async function swipeMovesOn({ page, viewport }) {
        if (!viewport.mobile) return;
        const slide = page.locator('[data-slide]');
        const box = await slide.boundingBox();
        if (!box) throw new Error('slide not found');
        const y = box.y + box.height / 2;
        const touch = (x) => [{ identifier: 1, clientX: x, clientY: y, pageX: x, pageY: y }];
        await slide.dispatchEvent('touchstart', { touches: touch(box.x + box.width - 30), changedTouches: touch(box.x + box.width - 30) });
        await slide.dispatchEvent('touchend', { touches: [], changedTouches: touch(box.x + 30) });
        await page.getByText('Ask your portfolio anything').first().waitFor({ state: 'visible', timeout: 2000 });
      },
      { scroll: 'bottom' },
      { expectText: 'trademarks of their owners' },
      { tap: 'role=link[name="Back to home"]' },
      { expectUrl: '/dev/app' },
    ],
  })),
];
