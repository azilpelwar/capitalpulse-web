/**
 * `npm run ui:check` routes and interaction steps for the Overview page.
 * Imported by scripts/ui-check.routes.mjs. Nothing here names a holding: the
 * steps read what is on screen.
 *
 *   npm run ui:check -- --only=overview,overview-many,overview-sectors,overview-holdings-error,overview-stale,overview-empty --widths=360,430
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
  // The chart sits in the hero card, beside the net worth.
  const card = page.locator('section', { has: page.getByTestId('trend-headline') }).first();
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

/**
 * Reading the chart never moves it, and the TradingView logo lying over the plot
 * does not interrupt the reading. Either one makes the headline flicker.
 */
async function trendChartHoldsStillUnderThePointer({ page, viewport }) {
  if (viewport.mobile) return;
  const headline = page.getByTestId('trend-headline').first();
  const chart = page.getByRole('img', { name: /^Investments over/ }).first();
  await chart.scrollIntoViewIfNeeded();
  await page.mouse.move(5, 5);
  await page.waitForTimeout(150);
  const today = (await headline.textContent())?.trim();
  const rest = await chart.boundingBox();
  const logo = await chart.locator('a').first().boundingBox();
  if (!rest || !logo) throw new Error('the trend chart or its logo is not there');
  const y = logo.y + logo.height / 2;
  for (let x = logo.x - 4; x <= logo.x + logo.width + 60; x += 3) {
    await page.mouse.move(x, y);
    await page.waitForTimeout(20);
    if ((await headline.textContent())?.trim() === today) {
      throw new Error(`the headline fell back to today ${Math.round(x - logo.x)}px from the start of the logo`);
    }
    const now = await chart.boundingBox();
    if (Math.abs(now.y - rest.y) > 0.5) throw new Error(`the chart moved ${now.y - rest.y}px while it was being read`);
  }
  await page.mouse.move(5, 5);
  await page.waitForTimeout(150);
  if ((await headline.textContent())?.trim() !== today) throw new Error('the headline did not go back to today');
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

const act = (viewport, locator) => (viewport.mobile ? locator.tap() : locator.click());

/** A menu that is open sits inside the screen and its rows are touch sized on a phone. */
async function menuFitsScreen(page, viewport, what) {
  const menu = await page.getByRole('menu').boundingBox();
  if (!menu || menu.x < 0 || menu.x + menu.width > viewport.width + 0.5) {
    throw new Error(`the ${what} menu leaves the screen: ${JSON.stringify(menu)}`);
  }
  if (!viewport.mobile) return;
  for (const item of await page.getByRole('menuitem').all()) {
    const box = await item.boundingBox();
    if (!box || box.height < MIN_TOUCH - 0.5) throw new Error(`a ${what} menu row is ${Math.round(box?.height ?? 0)}px tall`);
  }
}

/**
 * Header actions: one row, one primary button, everything else an icon button
 * with a name. Nothing is lost: both exports and Refresh are reachable at every
 * width (in one "More actions" menu on a narrow phone), by touch and by keyboard.
 */
async function headerActions({ page, viewport, expect }) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const header = page.locator('header').filter({ has: page.getByRole('heading', { level: 1, name: 'Overview' }) });
  const controls = header.locator('select, button');
  const boxes = [];
  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    if (box) boxes.push(box);
  }
  if (boxes.length < 3) throw new Error(`expected at least 3 header controls, found ${boxes.length}`);
  const centres = boxes.map((box) => box.y + box.height / 2);
  if (Math.max(...centres) - Math.min(...centres) > 6) {
    throw new Error(`the header actions wrap onto ${new Set(centres.map((c) => Math.round(c / 20))).size} rows at ${viewport.width}px`);
  }
  for (const box of boxes) {
    if (box.height < MIN_TOUCH - 0.5 || box.width < MIN_TOUCH - 0.5) {
      throw new Error(`a header control is ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
  }
  // Exactly one button with words on it: the primary action.
  const worded = await header.locator('button').evaluateAll((nodes) => nodes.filter((node) => node.textContent.trim()).map((node) => node.textContent.trim()));
  if (worded.join('|') !== 'Add holding') throw new Error(`buttons with text in the header: ${worded.join(', ') || 'none'}`);

  const overflow = header.getByRole('button', { name: 'More actions' });
  const narrow = (await overflow.count()) > 0;
  const menuButton = narrow ? overflow : header.getByRole('button', { name: 'Export', exact: true });
  await act(viewport, menuButton);
  await expect.visible('role=menuitem[name="Export CSV"]');
  await expect.visible('role=menuitem[name="Export PDF"]');
  if (narrow) await expect.visible('role=menuitem[name="Refresh"]');
  else await expect.visible('role=button[name="Refresh"]');
  await menuFitsScreen(page, viewport, 'header');
  await page.keyboard.press('Escape');
  await expect.hidden('role=menu');

  // Keyboard: open with ArrowDown, move, close with Escape, focus returns to the button.
  await menuButton.focus();
  await page.keyboard.press('ArrowDown');
  await expect.visible('role=menu');
  const focused = () => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
  if ((await focused()) !== 'Export CSV') throw new Error(`the first menu row is not focused: "${await focused()}"`);
  await page.keyboard.press('ArrowDown');
  if ((await focused()) !== 'Export PDF') throw new Error(`ArrowDown did not move: "${await focused()}"`);
  await page.keyboard.press('Escape');
  await expect.hidden('role=menu');
  const back = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  if (back !== (narrow ? 'More actions' : 'Export')) throw new Error(`focus went to "${back}" after Escape`);

  // Refresh reloads the page data and the dashboard comes back.
  if (narrow) {
    await act(viewport, menuButton);
    await act(viewport, page.getByRole('menuitem', { name: 'Refresh' }));
  } else {
    await act(viewport, header.getByRole('button', { name: 'Refresh' }));
  }
  await expect.visible('[data-testid="overview-headline"]');
}

/**
 * Insight cards (the shared InsightCard): the sentence and the links use the
 * full width of the card, under a title row that holds the icon and controls.
 * Exported for the other pages' checks.
 */
export async function insightCardsUseFullWidth({ page }) {
  const problems = await page.evaluate(() => {
    const found = [];
    // Rows of a list in one card lay the sentence out beside its links where there is room: cards only.
    for (const card of document.querySelectorAll('article[aria-labelledby]:not([data-variant="row"])')) {
      const sentence = card.querySelector('p');
      const title = card.querySelector('h3');
      if (!sentence || !title) continue;
      const style = getComputedStyle(card);
      const inner = card.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const width = sentence.getBoundingClientRect().width;
      if (width < inner - 1) found.push(`"${title.textContent.trim().slice(0, 30)}": sentence ${Math.round(width)}px of ${Math.round(inner)}px`);
      if (sentence.getBoundingClientRect().top < title.getBoundingClientRect().bottom - 1) {
        found.push(`"${title.textContent.trim().slice(0, 30)}": the sentence is beside the title, not under it`);
      }
      for (const button of card.querySelectorAll('button[aria-label]')) {
        const box = button.getBoundingClientRect();
        if (Math.abs(box.top + box.height / 2 - (title.getBoundingClientRect().top + 14)) > 16) {
          found.push(`"${title.textContent.trim().slice(0, 30)}": ${button.getAttribute('aria-label')} is not on the title row`);
        }
      }
    }
    return found;
  });
  if (problems.length > 0) throw new Error(`insight cards do not use the full width: ${problems.join('; ')}`);
}

/** No raw machine key (snake case, or an all lower-case name) is printed as a group label. */
async function noRawKeysInLabels({ page }) {
  const raw = await page.evaluate(() => {
    const found = [];
    const cards = [...document.querySelectorAll('section[aria-label="Where the money sits"] tbody tr')];
    for (const row of cards) {
      const label = row.querySelector('span.truncate')?.textContent?.trim() ?? '';
      if (/_/.test(label) || /^[a-z]/.test(label)) found.push(label);
    }
    return found;
  });
  if (raw.length > 0) throw new Error(`raw keys shown as labels: ${raw.join(', ')}`);
}

/**
 * Holdings map with many holdings: plenty of boxes, none of them a "+N more"
 * box, no box that swallows the map, a summary line whose numbers add up with
 * the Holdings tile, and a link to the full list.
 */
async function mapWithManyHoldings({ page, viewport }) {
  const card = page.getByRole('region', { name: 'Holdings', exact: true });
  await card.scrollIntoViewIfNeeded();
  await card.locator('[data-tile]').first().waitFor({ state: 'visible' });
  const facts = await card.evaluate((node) => {
    const map = node.querySelector('[role="group"]').getBoundingClientRect();
    const tiles = [...node.querySelectorAll('[data-tile]')].map((tile) => {
      const box = tile.getBoundingClientRect();
      return { id: tile.getAttribute('data-tile'), area: box.width * box.height, label: tile.textContent.trim(), clipped: [...tile.querySelectorAll('span.truncate')].some((s) => s.scrollWidth > s.clientWidth + 1 && tile.offsetWidth < 96) };
    });
    return { mapArea: map.width * map.height, tiles, summary: node.querySelector('[data-testid="map-summary"]')?.textContent ?? '' };
  });
  const least = viewport.mobile ? 12 : 24;
  if (facts.tiles.length < least) throw new Error(`the map draws only ${facts.tiles.length} boxes at ${viewport.width}px`);
  if (facts.tiles.some((tile) => /more$/.test(tile.label) || tile.id === '__more__')) throw new Error('the map still has a "+N more" box');
  const largest = Math.max(...facts.tiles.map((tile) => tile.area));
  if (largest > facts.mapArea * 0.35) throw new Error(`one box is ${Math.round((largest / facts.mapArea) * 100)}% of the map`);
  const clipped = facts.tiles.filter((tile) => tile.clipped);
  if (clipped.length > 0) throw new Error(`small boxes with a clipped label: ${clipped.map((tile) => tile.id).join(', ')}`);

  const match = facts.summary.match(/The (\d+) largest of (\d+) securities are drawn\. The other (\d+) (?:is|are) ([\d.<]+%) of your investments.*held as (\d+) holdings.*See all (\d+) holdings/);
  if (!match) throw new Error(`the map summary does not read as expected: "${facts.summary}"`);
  const [, drawn, securities, others, , holdings, linked] = match.map(Number);
  if (drawn !== facts.tiles.length) throw new Error(`the summary says ${drawn} boxes, the map has ${facts.tiles.length}`);
  if (drawn + others !== securities) throw new Error(`${drawn} + ${others} is not ${securities}`);
  if (holdings !== linked) throw new Error(`the summary says ${holdings} holdings, the link ${linked}`);
  const counts = (await page.locator('[data-testid="overview-counts"]').textContent()) ?? '';
  if (!counts.includes(`${holdings} holdings`)) throw new Error(`the hero says "${counts.trim()}", the map ${holdings} holdings`);
}

/** A small box has no label; its tooltip names it. */
async function smallTileHasTooltip({ page, viewport, expect, shot }) {
  const tiles = page.getByRole('region', { name: 'Holdings', exact: true }).locator('[data-tile]');
  const count = await tiles.count();
  const tile = tiles.nth(count - 1);
  await tile.scrollIntoViewIfNeeded();
  if (viewport.mobile) await tile.tap();
  else await tile.hover();
  await expect.visible('role=tooltip >> visible=true');
  const tip = page.locator('[role="tooltip"]:visible').last();
  const text = (await tip.textContent())?.trim() ?? '';
  if (text.length < 3) throw new Error('the tooltip of a small box is empty');
  const box = await tip.boundingBox();
  if (!box || box.x < 0 || box.x + box.width > viewport.width + 0.5) throw new Error(`the tooltip leaves the screen: ${JSON.stringify(box)}`);
  await shot('map-small-tile');
}

/**
 * The numbers Overview and Holdings both print are the same: holdings count
 * and how many holdings are down more than 10%.
 */
async function pagesAgree({ page }) {
  const read = async (patterns) => {
    const text = await page.locator('#root').innerText();
    return Object.fromEntries(Object.entries(patterns).map(([key, pattern]) => [key, text.match(pattern)?.[1] ?? null]));
  };
  const overviewUrl = new URL(page.url());
  overviewUrl.pathname = '/dev/app/overview';
  overviewUrl.search = '?scenario=many';
  await page.goto(overviewUrl.href);
  await page.locator('[data-testid="overview-headline"]').waitFor({ state: 'visible' });
  await page.getByText(/down more than 10%/).first().waitFor({ state: 'visible' });
  const overview = await read({
    holdings: /(\d+) holdings · /,
    down: /(\d+) holdings? (?:is|are) down more than 10%/,
  });
  const holdingsUrl = new URL(overviewUrl.href);
  holdingsUrl.pathname = '/dev/app/portfolio';
  await page.goto(holdingsUrl.href);
  await page.locator('[data-testid="holdings-biggest"]').waitFor({ state: 'visible' });
  // The quick look counts the same holdings as the insight (which a phone keeps behind a toggle).
  await page.getByText(/Down more than 10%/).first().waitFor({ state: 'visible' });
  const holdings = await read({
    holdings: /All (\d+) holdings in/,
    down: /Down more than 10%\s+(\d+)/,
  });
  for (const key of ['holdings', 'down']) {
    if (overview[key] == null || overview[key] !== holdings[key]) {
      throw new Error(`Overview and Holdings disagree on ${key}: ${overview[key]} against ${holdings[key]}`);
    }
  }
}

/** The map's link opens the full list. */
async function mapLinkOpensHoldings({ page, viewport, expect }) {
  const link = page.getByRole('region', { name: 'Holdings', exact: true }).getByRole('link', { name: /See all \d+ holdings/ });
  await link.scrollIntoViewIfNeeded();
  await act(viewport, link);
  await expect.url(/\/dev\/app\/portfolio/);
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
async function lastControlIsReachable({ page, viewport }) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  const last = page.getByRole('region', { name: 'Holdings', exact: true }).getByRole('link', { name: /See (all \d+ holdings|the holding)/ });
  const box = await last.boundingBox();
  if (!box) throw new Error('the last control is not on the page');
  const covered = await page.evaluate(
    ({ x, y }) => {
      const top = document.elementFromPoint(x, y);
      return top?.closest('a[href]') ? null : (top?.tagName ?? 'nothing') + ' ' + (top?.className ?? '');
    },
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  if (covered) throw new Error(`the last control is covered by ${covered}`);
  const nav = await page.evaluate(() => {
    const bars = [...document.querySelectorAll('nav')].filter((node) => getComputedStyle(node).position === 'fixed');
    const bar = bars.find((node) => node.getBoundingClientRect().top > window.innerHeight / 2);
    return bar ? bar.getBoundingClientRect().top : null;
  });
  if (viewport.mobile && nav != null && box.y + box.height > nav + 0.5) {
    throw new Error(`the last control (bottom ${Math.round(box.y + box.height)}) is under the bottom bar (top ${Math.round(nav)})`);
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
      headerActions,
      { screenshot: 'header' },
      insightCardsUseFullWidth,
      noRawKeysInLabels,
      // Hide amounts is reachable and masks money everywhere; then restore.
      { tap: HIDE },
      { expectVisible: SHOW },
      { expectText: '••••' },
      noAmountsInText,
      { screenshot: 'amounts-hidden' },
      { tap: SHOW },
      { expectVisible: HIDE },
      // Net worth trend: every range, then read a day off the chart.
      pick('Chart range', '1M'),
      pick('Chart range', '3M'),
      pick('Chart range', '6M'),
      { wait: 400 },
      trendChartReadsADay,
      trendChartHoldsStillUnderThePointer,
      pick('Chart range', '1Y'),
      // Where the money sits.
      pick('Split by', 'Institution'),
      { screenshot: 'split-institution' },
      pick('Split by', 'Account type'),
      pick('Split by', 'Currency'),
      pick('Split by', 'Asset class'),
      { expectVisible: '[data-testid="allocation-ring"]' },
      // One Holdings card: movers, the largest, the map; one period switch for movers and map.
      pick('Period', 'All time'),
      pick('Period', '1 month'),
      pick('Period', 'Today'),
      pick('Holdings view', 'Largest'),
      { expectHidden: 'role=radiogroup[name="Period"]' },
      pick('Holdings view', 'Map'),
      mapTileOpensTooltip,
      pick('Period', 'All time'),
      pick('Period', 'Today'),
      { screenshot: 'holdings-map' },
      pick('Holdings view', 'Movers'),
      // Insights: menu, dismiss, mute.
      insightMenuAndDismiss,
      insightMute,
      { screenshot: 'insights-after' },
      // Bottom of the page.
      lastControlIsReachable,
      { screenshot: 'bottom' },
      insightActionOpensHoldings,
      // Bottom bar (phone) / top nav (desktop) navigates.
      { tap: 'role=button[name="Spending"] >> visible=true' },
      { expectUrl: '/dev/app/spending' },
    ],
  },
  {
    // About 190 invented holdings with a long tail, the same security in several
    // accounts, raw keys, missing account types and unknown cost.
    name: 'overview-many',
    path: '/dev/app/overview?scenario=many',
    waitFor: '[data-testid="overview-headline"]',
    steps: [
      touchTargets,
      headerActions,
      insightCardsUseFullWidth,
      { expectText: 'cost unknown' },
      // Labels: no raw key, a missing account type explained, hand-entered named as such.
      noRawKeysInLabels,
      pick('Split by', 'Institution'),
      { expectText: 'CDSL' },
      { expectText: 'Mutual Funds' },
      noRawKeysInLabels,
      pick('Split by', 'Account type'),
      { expectText: 'Other accounts' },
      { expectText: 'Added by hand' },
      { expectText: 'account type is not on record' },
      { expectHidden: 'role=region[name="Where the money sits"] >> text=/^Manual$/' },
      noRawKeysInLabels,
      { screenshot: 'account-type' },
      pick('Split by', 'Sector'),
      noRawKeysInLabels,
      // A long split shows its largest rows; the rest sit behind "+N more".
      pick('Split by', 'Institution'),
      async function splitIsCapped({ page }) {
        const rows = await page.getByRole('region', { name: 'Where the money sits' }).locator('tbody tr').count();
        if (rows > 6) throw new Error(`Where the money sits lists ${rows} rows before "+N more"`);
      },
      { tap: 'role=region[name="Where the money sits"] >> role=button[name=/^\\+\\d+ more/]' },
      noRawKeysInLabels,
      { tap: 'role=region[name="Where the money sits"] >> role=button[name="Show fewer"]' },
      // The map.
      pick('Holdings view', 'Map'),
      mapWithManyHoldings,
      mapTileOpensTooltip,
      smallTileHasTooltip,
      pick('Period', 'All time'),
      { screenshot: 'map-all-time' },
      // Hide amounts still masks everything.
      { tap: HIDE },
      noAmountsInText,
      { tap: SHOW },
      mapLinkOpensHoldings,
      pagesAgree,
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
      pick('Holdings view', 'Largest'),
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
      { expectText: 'Could not load every holding.' },
      { expectVisible: 'role=region[name="Where the money sits"]' },
      { tap: 'role=button[name="Try again"]' },
      { expectText: 'Could not load every holding.' },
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
