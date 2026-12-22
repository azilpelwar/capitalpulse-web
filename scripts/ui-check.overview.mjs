/**
 * `npm run ui:check` routes and interaction steps for the Overview page.
 * Imported by scripts/ui-check.routes.mjs. Nothing here names a holding: the
 * steps read what is on screen.
 *
 *   npm run ui:check -- --only=overview,overview-sectors,overview-holdings-error,overview-stale,overview-empty --widths=360,430
 */
const HIDE = 'role=button[name="Hide amounts"] >> visible=true';
const SHOW = 'role=button[name="Show amounts"] >> visible=true';
const MIN_TOUCH = 40;

const inGroup = (group, radio) => `role=radiogroup[name="${group}"] >> role=radio[name="${radio}"]`;
const checked = (group, radio) => `role=radiogroup[name="${group}"] >> role=radio[name="${radio}"][checked]`;

/** Pick a segment (tap on touch, click with a mouse) and check that it took. */
function pick(group, radio) {
  return async function pickSegment({ page, viewport, expect }) {
    const target = page.locator(inGroup(group, radio)).first();
    await target.scrollIntoViewIfNeeded();
    if (viewport.mobile) await target.tap();
    else await target.click();
    await expect.visible(checked(group, radio));
  };
}

/** The chart's headline follows the pointer: hover with a mouse, tap on a phone. */
async function trendChartReadsADay({ page, viewport, expect }) {
  const card = page.getByRole('region', { name: 'Net worth trend' });
  const headline = card.getByTestId('trend-headline');
  const today = (await headline.textContent())?.trim();
  const canvas = card.locator('canvas').first();
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('the trend chart has no canvas');
  const x = box.x + box.width * 0.25;
  const y = box.y + box.height * 0.5;

  if (viewport.mobile) {
    await page.touchscreen.tap(x, y);
    await expect.visible('role=button[name="Back to today"]');
  } else {
    await page.mouse.move(x - 20, y);
    await page.mouse.move(x, y, { steps: 4 });
  }
  await page.waitForFunction(
    (before) => document.querySelector('[data-testid="trend-headline"]')?.textContent?.trim() !== before,
    today,
    { timeout: 5000 },
  );
  await card.getByText(/ to /).first().waitFor({ state: 'visible', timeout: 5000 });

  if (viewport.mobile) {
    await page.getByRole('button', { name: 'Back to today' }).tap();
  } else {
    await page.mouse.move(box.x + box.width / 2, box.y - 150);
  }
  await page.waitForFunction(
    (before) => document.querySelector('[data-testid="trend-headline"]')?.textContent?.trim() === before,
    today,
    { timeout: 5000 },
  );
}

/** A map box opens its tooltip on tap / hover, inside the viewport. */
async function mapTileOpensTooltip({ page, viewport, expect, shot }) {
  const tile = page.locator('[data-tile]').first();
  await tile.scrollIntoViewIfNeeded();
  if (viewport.mobile) await tile.tap();
  else await tile.hover();
  await expect.visible('role=tooltip >> visible=true');
  const tip = await page.locator('[role="tooltip"]:visible').last().boundingBox();
  if (!tip || tip.x < 0 || tip.x + tip.width > viewport.width + 0.5) {
    throw new Error(`the map tooltip leaves the screen: ${JSON.stringify(tip)}`);
  }
  await shot('map-tooltip');
}

/** Insight card: the overflow menu opens and closes, and Dismiss removes the card. */
async function insightMenuAndDismiss({ page, viewport, expect }) {
  const list = page.getByRole('region', { name: 'Portfolio insights' });
  const first = list.getByRole('article').first();
  await first.scrollIntoViewIfNeeded();
  const title = (await first.getByRole('heading').textContent())?.trim();
  const act = (locator) => (viewport.mobile ? locator.tap() : locator.click());

  await act(first.getByRole('button', { name: 'More options' }));
  await expect.visible('role=menuitem[name="Don\'t show this kind again"]');
  const menu = await page.getByRole('menu').boundingBox();
  if (!menu || menu.x < 0 || menu.x + menu.width > viewport.width + 0.5) {
    throw new Error(`the insight menu leaves the screen: ${JSON.stringify(menu)}`);
  }
  await page.keyboard.press('Escape');
  await expect.hidden('role=menu');

  await act(first.getByRole('button', { name: 'Dismiss' }));
  await page.waitForFunction(
    (text) => ![...document.querySelectorAll('article h3')].some((node) => node.textContent?.trim() === text),
    title,
    { timeout: 5000 },
  );
}

/** "Don't show this kind again" removes the card too. */
async function insightMute({ page, viewport, expect }) {
  const list = page.getByRole('region', { name: 'Portfolio insights' });
  const first = list.getByRole('article').first();
  const title = (await first.getByRole('heading').textContent())?.trim();
  const act = (locator) => (viewport.mobile ? locator.tap() : locator.click());
  await act(first.getByRole('button', { name: 'More options' }));
  await act(page.getByRole('menuitem', { name: "Don't show this kind again" }));
  await expect.hidden('role=menu');
  await page.waitForFunction(
    (text) => ![...document.querySelectorAll('article h3')].some((node) => node.textContent?.trim() === text),
    title,
    { timeout: 5000 },
  );
}

/** With amounts hidden, no money is left in the page text (percentages stay). */
async function noAmountsInText({ page }) {
  const text = await page.locator('main, #root').first().innerText();
  const leak = text.match(/(?:C\$|CA\$|US\$|\$|₹)\s?\d[\d,.]*/);
  if (leak) throw new Error(`an amount is still readable with amounts hidden: "${leak[0]}"`);
  if (!text.includes('••••')) throw new Error('nothing is masked');
}

/** Everything tappable in the page content is at least 40px on a phone. */
async function touchTargets({ page, viewport }) {
  if (!viewport.mobile) return;
  const small = await page.evaluate((min) => {
    const found = [];
    // The page content only: the app header and bottom bar are the shell's.
    const scope = document.querySelector('[data-testid="overview-headline"]')?.closest('.max-w-cp')?.parentElement;
    if (!scope) return ['page content not found'];
    for (const el of scope.querySelectorAll('a[href], button, [role="radio"], select')) {
      if (el.closest('[data-chart-mark]') || el.closest('[data-ui-check-ignore]')) continue;
      // The chart library's own attribution link, and the shared insight card's controls.
      if (el.closest('.tv-lightweight-charts') || el.id === 'tv-attr-logo' || el.closest('article')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      if (rect.height < min - 0.5 || rect.width < min - 0.5) {
        found.push(`<${el.tagName.toLowerCase()}> "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(rect.width)}x${Math.round(rect.height)}`);
      }
    }
    return found;
  }, MIN_TOUCH);
  if (small.length > 0) throw new Error(`touch targets under ${MIN_TOUCH}px: ${small.join('; ')}`);
}

/** The last control of the page can be scrolled clear of the fixed bottom bar and used. */
async function lastControlIsReachable({ page, viewport, expect }) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  const last = page.locator(inGroup('Group gain by', 'Institution')).first();
  const box = await last.boundingBox();
  if (!box) throw new Error('the last control is not on the page');
  const covered = await page.evaluate(
    ({ x, y }) => {
      const top = document.elementFromPoint(x, y);
      return top?.closest('[role="radio"]') ? null : (top?.tagName ?? 'nothing') + ' ' + (top?.className ?? '');
    },
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  if (covered) throw new Error(`the last control is covered by ${covered}`);
  if (viewport.mobile) await last.tap();
  else await last.click();
  await expect.visible(checked('Group gain by', 'Institution'));

  // The very last row sits above the bottom bar too (the list just changed length).
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  const lastRow = page.getByRole('region', { name: 'Where the gain comes from' }).locator('li').last();
  const row = await lastRow.boundingBox();
  const nav = await page.evaluate(() => {
    const bars = [...document.querySelectorAll('nav')].filter((node) => getComputedStyle(node).position === 'fixed');
    const bar = bars.find((node) => node.getBoundingClientRect().top > window.innerHeight / 2);
    return bar ? bar.getBoundingClientRect().top : null;
  });
  if (row && nav != null && row.y + row.height > nav + 0.5) {
    throw new Error(`the last row (bottom ${Math.round(row.y + row.height)}) is under the bottom bar (top ${Math.round(nav)})`);
  }
}

/** An insight's action opens Holdings with a filter in the URL. */
async function insightActionOpensHoldings({ page, viewport, expect }) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const link = page.getByRole('region', { name: 'Portfolio insights' }).locator('a[href*="/portfolio?"]').first();
  await link.scrollIntoViewIfNeeded();
  if (viewport.mobile) await link.tap();
  else await link.click();
  await expect.url(/\/dev\/app\/portfolio\?(q|sector|currency|sort)=/);
}

export const OVERVIEW_ROUTES = [
  {
    name: 'overview',
    path: '/dev/app/overview',
    waitFor: '[data-testid="overview-headline"]',
    steps: [
      touchTargets,
      // Hide amounts is reachable and masks money everywhere; then restore.
      { tap: HIDE },
      { expectVisible: SHOW },
      { expectText: '••••' },
      noAmountsInText,
      { screenshot: 'amounts-hidden' },
      { tap: SHOW },
      { expectVisible: HIDE },
      // Net worth trend: every range, then read a day off the chart.
      pick('Net worth range', '1M'),
      pick('Net worth range', '3M'),
      pick('Net worth range', '6M'),
      { wait: 400 },
      trendChartReadsADay,
      pick('Net worth range', '1Y'),
      // Where the money sits.
      pick('Split by', 'Institution'),
      { screenshot: 'split-institution' },
      pick('Split by', 'Account type'),
      pick('Split by', 'Currency'),
      // Holdings map.
      mapTileOpensTooltip,
      pick('Colour the map by', 'All time'),
      pick('Colour the map by', 'Today'),
      // Movers.
      pick('Movers period', 'All time'),
      pick('Movers period', 'Today'),
      // Insights: menu, dismiss, mute.
      insightMenuAndDismiss,
      insightMute,
      { screenshot: 'insights-after' },
      // Bottom of the page.
      lastControlIsReachable,
      { screenshot: 'bottom' },
      pick('Group gain by', 'Currency'),
      insightActionOpensHoldings,
      // Bottom bar (phone) / top nav (desktop) navigates.
      { tap: 'role=button[name="Spending"] >> visible=true' },
      { expectUrl: '/dev/app/spending' },
    ],
  },
  {
    // Holdings that carry a sector (the API does not send one yet).
    name: 'overview-sectors',
    path: '/dev/app/overview?scenario=sectors',
    waitFor: '[data-testid="overview-headline"]',
    steps: [
      pick('Split by', 'Sector'),
      { expectText: 'Unclassified' },
      { scroll: 'text=Bar colour is the sector' },
      { screenshot: 'sector' },
    ],
  },
  {
    // GET /portfolio fails: the page still works from analytics data.
    name: 'overview-holdings-error',
    path: '/dev/app/overview?scenario=holdings-error',
    waitFor: '[data-testid="overview-headline"]',
    ignoreConsole: [/Failed to load holdings for the overview/, /Failed to load resource: the server responded with a status of 500/, /Failed to load portfolio|Failed to fetch portfolio/],
    steps: [
      { expectText: 'Could not load your holdings for the map.' },
      { expectVisible: 'role=region[name="Largest holdings"]' },
      { tap: 'role=button[name="Try again"]' },
      { expectText: 'Could not load your holdings for the map.' },
    ],
  },
  {
    name: 'overview-stale',
    path: '/dev/app/overview?scenario=stale',
    waitFor: '[data-testid="overview-headline"]',
    steps: [{ expectText: 'Prices are out of date for 3 holdings' }, { expectVisible: 'role=link[name="Check connections"]' }],
  },
  {
    name: 'overview-empty',
    path: '/dev/app/overview?scenario=empty',
    steps: [{ expectVisible: '[data-testid="get-started"]' }, { scroll: 'bottom' }],
  },
];
