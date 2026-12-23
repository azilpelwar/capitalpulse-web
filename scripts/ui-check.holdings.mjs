/**
 * UI check steps for the Holdings review fixes, on the large invented
 * portfolio (`?scenario=many`: wide numbers, fund names, unknown cost, price
 * lines with some missing).
 *
 *   npm run ui:check -- --only=portfolio-many,portfolio-plain,overview-many-lines --widths=360,430
 *
 * The steps measure the page rather than look at it: where each piece of text
 * actually sits, whether a select's text fits beside its arrow, how many chips
 * a filter group shows.
 */

const MANY = '/dev/app/portfolio?scenario=many';
const SORT = 'label:has-text("Sort") select';

/** Widths the table is checked at on a desktop run, across the 768 to 1279 range and beyond. */
const TABLE_WIDTHS = [768, 820, 900, 1024, 1100, 1180, 1279, 1280, 1440, 1920];

/**
 * Runs in the page. Finds text that leaves its own cell or touches the text of
 * the next cell, in every holdings table and every stacked holding on screen.
 * Text is measured by its own ink boxes (a Range over the text nodes), so a
 * cell that clips or overflows is caught even though its box looks fine.
 */
function findOverlaps() {
  const problems = [];
  const inkOf = (el) => {
    const rects = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      const parent = node.parentElement;
      if (!parent || parent.closest('.sr-only')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) if (rect.width > 0 && rect.height > 0) rects.push(rect);
    }
    for (const svg of el.querySelectorAll('svg')) {
      const rect = svg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) rects.push(rect);
    }
    if (rects.length === 0) return null;
    return {
      left: Math.min(...rects.map((r) => r.left)),
      right: Math.max(...rects.map((r) => r.right)),
      top: Math.min(...rects.map((r) => r.top)),
      bottom: Math.max(...rects.map((r) => r.bottom)),
    };
  };
  const label = (el) => (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const crosses = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

  let cells = 0;
  for (const table of document.querySelectorAll('[data-holdings-table]')) {
    const scroller = table.parentElement;
    if (scroller && scroller.scrollWidth > scroller.clientWidth + 1) {
      problems.push(`table scrolls sideways (${scroller.scrollWidth} > ${scroller.clientWidth})`);
    }
    for (const row of table.querySelectorAll('tr')) {
      const inks = [];
      for (const cell of row.children) {
        const box = cell.getBoundingClientRect();
        // The holding's name is allowed to end in an ellipsis; its ink is its clipped box.
        const clipped = cell.matches('th[scope="row"]');
        const ink = clipped ? box : inkOf(cell);
        if (!ink) continue;
        cells += 1;
        if (!clipped && (ink.left < box.left - 0.5 || ink.right > box.right + 0.5)) {
          problems.push(`"${label(cell)}" is ${Math.round(ink.right - ink.left)}px wide in a ${Math.round(box.width)}px cell`);
        }
        inks.push({ ink, cell });
      }
      for (let i = 0; i < inks.length; i += 1) {
        for (let j = i + 1; j < inks.length; j += 1) {
          if (crosses(inks[i].ink, inks[j].ink)) problems.push(`"${label(inks[i].cell)}" overlaps "${label(inks[j].cell)}"`);
        }
      }
    }
  }

  let cards = 0;
  for (const card of document.querySelectorAll('[data-holding]')) {
    if (card.getBoundingClientRect().width === 0) continue;
    cards += 1;
    const box = card.getBoundingClientRect();
    const parts = [...card.querySelectorAll('dt, dd, [data-price-line]')]
      .filter((el) => !el.closest('[data-price-line]') || el.matches('[data-price-line]'))
      .filter((el) => !(el.matches('dd') && el.querySelector('[data-price-line]')))
      .map((el) => ({ el, ink: inkOf(el) }))
      .filter((part) => part.ink);
    for (const { el, ink } of parts) {
      if (ink.left < box.left - 0.5 || ink.right > box.right + 0.5) problems.push(`"${label(el)}" runs out of its card`);
    }
    for (let i = 0; i < parts.length; i += 1) {
      for (let j = i + 1; j < parts.length; j += 1) {
        if (crosses(parts[i].ink, parts[j].ink)) problems.push(`"${label(parts[i].el)}" overlaps "${label(parts[j].el)}" in a card`);
      }
    }
  }
  return { problems: [...new Set(problems)].slice(0, 8), cells, cards };
}

/** Runs in the page. Selects whose chosen text does not fit beside the arrow, or that touch a neighbour. */
function findCrampedSelects() {
  const problems = [];
  const canvas = document.createElement('canvas').getContext('2d');
  const selects = [...document.querySelectorAll('main select, #root select')].filter((el) => el.getBoundingClientRect().width > 0);
  for (const select of new Set(selects)) {
    const style = getComputedStyle(select);
    canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const text = select.selectedOptions[0]?.textContent?.trim() ?? '';
    const room = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const needs = canvas.measureText(text).width;
    // A native arrow lives inside the padding box: leave it its 16px when the browser draws it.
    const nativeArrow = style.appearance !== 'none' && style.webkitAppearance !== 'none' ? 16 : 0;
    if (needs > room - nativeArrow + 1) problems.push(`select "${text}" needs ${Math.round(needs)}px, has ${Math.round(room - nativeArrow)}px`);
    const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
    if (lineHeight > select.clientHeight) problems.push(`select "${text}" line (${lineHeight}px) is taller than the control (${select.clientHeight}px)`);
    // Our own arrow must sit inside the right padding, clear of the text.
    const arrow = select.parentElement?.querySelector(':scope > span[aria-hidden="true"]');
    if (arrow) {
      const box = select.getBoundingClientRect();
      const textRight = box.left + parseFloat(style.paddingLeft) + Math.min(needs, room);
      if (arrow.getBoundingClientRect().left < textRight - 0.5) problems.push(`select "${text}" runs under its arrow`);
    }
    const box = select.getBoundingClientRect();
    const row = select.closest('section, nav, header, div');
    for (const other of row?.querySelectorAll('button, select, input, [role="radiogroup"]') ?? []) {
      if (other === select || other.contains(select) || select.contains(other)) continue;
      const rect = other.getBoundingClientRect();
      if (rect.width === 0) continue;
      const overlap = box.left < rect.right - 0.5 && rect.left < box.right - 0.5 && box.top < rect.bottom - 0.5 && rect.top < box.bottom - 0.5;
      if (overlap) problems.push(`select "${text}" overlaps "${(other.textContent ?? other.getAttribute('aria-label') ?? '').trim().slice(0, 30)}"`);
    }
  }
  return { problems: [...new Set(problems)], count: new Set(selects).size };
}

async function assertNoOverlap(page, where) {
  const result = await page.evaluate(findOverlaps);
  if (result.cells + result.cards === 0) throw new Error(`${where}: no holdings rows to measure`);
  if (result.problems.length) throw new Error(`${where}: ${result.problems.join('; ')}`);
  return result;
}

async function assertSelectsFit(page, where) {
  const result = await page.evaluate(findCrampedSelects);
  if (result.count === 0) throw new Error(`${where}: no selects found`);
  if (result.problems.length) throw new Error(`${where}: ${result.problems.join('; ')}`);
}

/** The rows that are hardest to fit: largest quantities, highest prices, highest average cost. */
const HARD_SORTS = ['shares-desc', 'price-desc', 'avgCost-desc', 'gain-desc', 'value-desc'];

async function noOverlappingCells({ page, viewport }) {
  const widths = viewport.mobile ? [viewport.width] : TABLE_WIDTHS;
  const original = page.viewportSize();
  try {
    for (const width of widths) {
      if (!viewport.mobile) await page.setViewportSize({ width, height: original.height });
      for (const sort of HARD_SORTS) {
        await page.locator(SORT).selectOption(sort);
        await page.waitForTimeout(120);
        const measured = await assertNoOverlap(page, `${width}px, sorted ${sort}`);
        // From 1100px up the list must be a table, not stacked rows.
        if (!viewport.mobile && width >= 1100 && measured.cells === 0) throw new Error(`${width}px: expected a table`);
        await assertSelectsFit(page, `${width}px, sorted ${sort}`);
      }
    }
    // Hidden amounts change every width: measure again.
    await page.locator('role=button[name="Hide amounts"] >> visible=true').first().click();
    await page.waitForTimeout(150);
    await assertNoOverlap(page, 'amounts hidden');
    await page.locator('role=button[name="Show amounts"] >> visible=true').first().click();
  } finally {
    if (!viewport.mobile) await page.setViewportSize(original);
    await page.locator(SORT).selectOption('value-desc');
  }
}

async function tilesDoNotOverlap({ page }) {
  await assertNoOverlap(page, 'tiles');
}

async function chipGroupsShowAtMostFive({ page, viewport }) {
  // The chip rows sit behind "Filters" at every width.
  const filters = page.locator('role=button[name=/^Filters/]');
  if ((await filters.getAttribute('aria-expanded')) !== 'true') {
    if (viewport.mobile) await filters.tap();
    else await filters.click();
  }
  const groups = page.locator('[role="group"][aria-label^="Filter by"]');
  const count = await groups.count();
  if (count < 4) throw new Error(`expected at least 4 filter groups, found ${count}`);
  let expandable = 0;
  for (let i = 0; i < count; i += 1) {
    const group = groups.nth(i);
    const chips = await group.locator('button[aria-pressed]').count();
    if (chips > 5) throw new Error(`${await group.getAttribute('aria-label')}: ${chips} chips while collapsed`);
    if ((await group.locator('[data-chip-toggle]').count()) > 0) expandable += 1;
  }
  if (expandable < 2) throw new Error('expected at least two groups with a "+N more" chip');

  // Open the sector group, pick a chip from the hidden part, fold it again: the chip stays.
  const sector = page.locator('[role="group"][aria-label="Filter by sector"]');
  const toggle = sector.locator('[data-chip-toggle]');
  const more = (await toggle.textContent())?.trim() ?? '';
  if (!/^\+\d+ more$/.test(more)) throw new Error(`unexpected toggle text "${more}"`);
  await toggle.click();
  const all = await sector.locator('button[aria-pressed]').count();
  if (all <= 5) throw new Error('"+N more" did not show more chips');
  if (((await toggle.textContent()) ?? '').trim() !== 'Show less') throw new Error('expected "Show less" once open');
  const last = sector.locator('button[aria-pressed]').last();
  const picked = ((await last.textContent()) ?? '').replace(/\d+$/, '').trim();
  await last.click();
  await sector.locator('button[aria-pressed="true"]').waitFor({ state: 'visible', timeout: 5000 });
  await toggle.click();
  await sector.locator('[data-chip-toggle][aria-expanded="false"]').waitFor({ timeout: 5000 });
  const shown = await sector.locator('button[aria-pressed]').count();
  if (shown !== 5) throw new Error(`expected 5 chips once folded, found ${shown}`);
  const selected = sector.locator('button[aria-pressed="true"]');
  if ((await selected.count()) !== 1 || !((await selected.textContent()) ?? '').includes(picked)) {
    throw new Error(`the selected chip "${picked}" is not visible while the group is folded`);
  }
  await selected.click();
  await sector.locator('button[aria-pressed="true"]').waitFor({ state: 'detached', timeout: 5000 });

  // No raw key on any chip.
  const labels = await page.locator('[role="group"][aria-label^="Filter by"] button[aria-pressed]').allTextContents();
  const raw = labels.filter((text) => /[a-z]_[a-z]/.test(text) || /^[a-z]/.test(text.trim()));
  if (raw.length) throw new Error(`chips show raw keys: ${raw.join(', ')}`);
  if (viewport.mobile) await page.locator('role=button[name=/^Filters/]').tap();
}

async function paging({ page, viewport, expect }) {
  const range = page.locator('[data-testid="pagination-range"]');
  const rangeText = async () => ((await range.textContent()) ?? '').trim();
  const total = Number(/of (\d+)$/.exec(await rangeText())?.[1]);
  if (!(total > 150)) throw new Error(`expected a long list, got "${await rangeText()}"`);
  if (!(await rangeText()).startsWith('Showing 1 to 25 of')) throw new Error(`page 1 reads "${await rangeText()}"`);
  const rowsOnPage = () => page.locator('[data-holding-row], [data-holding]').count();
  const expectRange = async (prefix, what) => {
    await page
      .waitForFunction(
        (start) => document.querySelector('[data-testid="pagination-range"]')?.textContent?.trim().startsWith(start),
        prefix,
        { timeout: 5000 },
      )
      .catch(async () => {
        throw new Error(`${what} reads "${await rangeText()}"`);
      });
  };
  if ((await rowsOnPage()) !== 25) throw new Error(`expected 25 rows on a page, found ${await rowsOnPage()}`);

  await range.scrollIntoViewIfNeeded();
  // Phone: the compact control. Desktop: numbered pages with a gap.
  if (viewport.mobile) {
    await expect.visible('[data-testid="pagination-compact"]');
    await expect.hidden('[data-testid="pagination"] >> role=button[name="Page 2"]');
  } else {
    await expect.visible('[data-testid="pagination"] >> role=button[name="Page 2"]');
    await expect.text('…');
  }
  const next = page.locator('role=button[name="Next page"]');
  if (viewport.mobile) await next.tap();
  else await next.click();
  await expect.url(/[?&]page=2(&|$)/);
  await expectRange('Showing 26 to 50 of', 'page 2');

  // Jump to a page from the keyboard.
  const jump = page.getByLabel('Go to page');
  await jump.scrollIntoViewIfNeeded();
  await jump.fill('4');
  await jump.press('Enter');
  await expect.url(/[?&]page=4(&|$)/);
  await expectRange('Showing 76 to 100 of', 'page 4');

  // A larger page keeps the first row in view: row 76 is on page 2 of 50.
  await page.getByLabel('Holdings per page').selectOption('50');
  await expect.url(/[?&]page=2&size=50/);
  await expectRange('Showing 51 to 100 of', 'page 2 of 50');
  if ((await rowsOnPage()) !== 50) throw new Error(`expected 50 rows on a page, found ${await rowsOnPage()}`);

  // Previous / next from the keyboard.
  await page.locator('role=button[name="Previous page"]').focus();
  await page.keyboard.press('Enter');
  await expectRange('Showing 1 to 50 of', 'page 1 of 50');
  if (/[?&]page=/.test(page.url())) throw new Error('expected page 1 to leave ?page= out of the URL');

  // Sorting, searching and filtering go back to page 1.
  await page.locator('role=button[name="Next page"]').click();
  await expect.url(/[?&]page=2/);
  await page.locator(SORT).selectOption('symbol-asc');
  await expectRange('Showing 1 to 50 of', 'after sorting');
  if (/[?&]page=/.test(page.url())) throw new Error('sorting did not go back to page 1');
  await page.locator('role=button[name="Next page"]').click();
  await expectRange('Showing 51 to 100 of', 'page 2 again');
  await page.locator('role=searchbox[name="Search holdings"]').fill('fund');
  await expectRange('Showing 1 to ', 'after searching');
  if (/[?&]page=/.test(page.url())) throw new Error('searching did not go back to page 1');
  await page.locator('role=searchbox[name="Search holdings"]').fill('');
  await expectRange('Showing 1 to 50 of', 'after clearing the search');
  await page.getByLabel('Holdings per page').selectOption('25');
  await expectRange('Showing 1 to 25 of', '25 per page');
  await page.locator(SORT).selectOption('value-desc');
  await expectRange('Showing 1 to 25 of', 'back at the defaults');
  if (/[?&](page|size|sort)=/.test(page.url())) throw new Error(`defaults should leave the URL clean: ${page.url()}`);
}

async function groupsKeepTheirTotalsAcrossPages({ page, expect }) {
  const first = page.locator('section[data-group]').first();
  const header = ((await first.locator('header').textContent()) ?? '').replace(/\s+/g, ' ');
  const count = /(\d+) holdings/.exec(header)?.[1];
  if (!count || Number(count) <= 25) return; // the largest group fits one page: nothing to check
  await expect.visible('[data-testid="group-shown"]');
  const value = /Value\s*(\S+)/.exec(header)?.[1];
  await page.locator('role=button[name="Next page"]').click();
  await expect.url(/[?&]page=2/);
  await page.waitForFunction(() => document.querySelector('[data-testid="pagination-range"]')?.textContent?.includes('26 to 50'));
  const again = ((await page.locator('section[data-group]').first().locator('header').textContent()) ?? '').replace(/\s+/g, ' ');
  if (!again.includes(`${count} holdings`) || (value && !again.includes(value))) {
    throw new Error(`group totals changed with the page: "${header}" then "${again}"`);
  }
  await page.locator('role=button[name="Previous page"]').click();
}

async function linesAndNames({ page, viewport }) {
  const scope = viewport.mobile ? '[data-holding]' : '[data-holdings-table]';
  // Stocks first: the largest group is funds, which have no daily prices.
  await page.goto(page.url().replace(/([?&])group=[^&]*/, '$1').replace(/&$/, '') + '&group=none&type=stock');
  await page.locator('text=Value shown').first().waitFor();
  await page.locator(`${scope} svg[data-sparkline]`).first().waitFor({ state: 'visible', timeout: 5000 });
  const facts = await page.evaluate((selector) => {
    const lines = [...document.querySelectorAll(`${selector} svg[data-sparkline]`)];
    return {
      lines: lines.length,
      up: lines.filter((svg) => svg.dataset.sparkline === 'up').length,
      down: lines.filter((svg) => svg.dataset.sparkline === 'down').length,
      labelled: lines.every((svg) => /^((up|down) [\d.]+% in|level over|(up|down) over) (1 year|\d+ (months|days))$/.test(svg.getAttribute('aria-label') ?? '')),
      strokes: [...new Set(lines.map((svg) => svg.querySelector('polyline')?.getAttribute('stroke')))],
      axes: lines.reduce((sum, svg) => sum + svg.querySelectorAll('line, text, rect').length, 0),
      reasons: [...new Set([...document.querySelectorAll(`${selector} [data-price-line="none"]`)].map((el) => el.getAttribute('title')))],
    };
  }, scope);
  if (facts.lines < 10) throw new Error(`expected a price line on most rows, found ${facts.lines}`);
  if (facts.up === 0 || facts.down === 0) throw new Error('expected lines that went up and lines that went down');
  if (!facts.labelled) throw new Error('a line has no "up 4.2% in 1 year" style label');
  if (facts.axes > 0) throw new Error('a sparkline has axis marks');
  if (!facts.strokes.includes('var(--cp-gain)') || !facts.strokes.includes('var(--cp-loss)')) throw new Error(`unexpected line colours: ${facts.strokes}`);
  if (!facts.reasons.includes('Prices not available yet')) throw new Error(`missing "Prices not available yet": ${facts.reasons}`);

  // Funds: named, never by their internal code, and their missing line says why.
  await page.goto(page.url().replace('type=stock', 'type=mutual_fund'));
  await page.locator('text=Value shown').first().waitFor();
  await page.locator(`${scope} [data-price-line="none"]`).first().waitFor({ state: 'visible', timeout: 5000 });
  const funds = await page.evaluate((selector) => ({
    text: [...document.querySelectorAll(selector)].map((el) => el.textContent ?? '').join(' '),
    reasons: [...new Set([...document.querySelectorAll(`${selector} [data-price-line="none"]`)].map((el) => el.getAttribute('title')))],
    unknown: document.querySelectorAll(`${selector} [data-cost-unknown]`).length,
  }), scope);
  if (/\b[A-Z]{2,5}:\d/.test(funds.text)) throw new Error('a fund row shows its internal code');
  if (!funds.reasons.includes('No daily price history for this holding')) throw new Error(`missing the "no history" reason: ${funds.reasons}`);
  if (funds.unknown === 0) throw new Error('expected "Cost unknown" on some funds');
  const summary = (await page.locator('section[aria-label="Summary of the holdings shown"]').textContent()) ?? '';
  if (/\b[A-Z]{2,5}:\d/.test(summary)) throw new Error('the summary shows an internal code');
  if (!/left out: cost unknown/.test(summary)) throw new Error('the summary does not say how many holdings its gain leaves out');
}

/** Overview: a price line never runs into the figures or the name beside it. */
async function linesHaveRoom({ page }) {
  const problems = await page.evaluate(() => {
    const found = [];
    for (const line of document.querySelectorAll('[data-mover-line], [data-largest-line]')) {
      const box = line.getBoundingClientRect();
      if (box.width === 0) continue;
      const row = line.closest('a');
      for (const other of row.querySelectorAll('span.tabular-nums, span.truncate')) {
        if (other.contains(line) || line.contains(other)) continue;
        const rect = other.getBoundingClientRect();
        if (rect.width === 0) continue;
        const overlap = box.left < rect.right - 0.5 && rect.left < box.right - 0.5 && box.top < rect.bottom - 0.5 && rect.top < box.bottom - 0.5;
        if (overlap) found.push(`line overlaps "${(other.textContent ?? '').trim().slice(0, 24)}"`);
      }
    }
    return [...new Set(found)];
  });
  if (problems.length) throw new Error(problems.join('; '));
}

/* ------------------------------------------------------- holding details */

const DETAILS = '[data-testid="holding-details"]';
const HIDE_AMOUNTS = 'role=button[name="Hide amounts"] >> visible=true';
const SHOW_AMOUNTS = 'role=button[name="Show amounts"] >> visible=true';

const press = (viewport, target) => (viewport.mobile ? target.tap({ timeout: 5000 }) : target.click({ timeout: 5000 }));

/** Open the details of the holding with this headline, from whichever list is on screen. */
const openDetails = (title) =>
  async function openHoldingDetails({ page, viewport }) {
    const button = page.locator(`button[data-open-details]:text-is("${title}") >> visible=true`).first();
    await button.scrollIntoViewIfNeeded({ timeout: 5000 });
    await press(viewport, button);
    await page.locator(DETAILS).waitFor({ state: 'visible', timeout: 5000 });
    // Its price line comes from the page's one sparklines request.
    await page.waitForTimeout(300);
  };

async function closeDetails({ page, viewport }) {
  const panel = page.locator(DETAILS);
  if (viewport.mobile) await panel.getByRole('button', { name: 'Holdings' }).tap();
  else await panel.getByRole('button', { name: 'Close details' }).click();
  await panel.waitFor({ state: 'hidden', timeout: 3000 });
}

/**
 * The panel is the whole screen on a phone, a 420px column beside or over the
 * page otherwise; nothing in it is cut off or pushed sideways; from 1440px the
 * page gives up the room, so no holding sits under it.
 */
async function detailsFit({ page, viewport }) {
  const problems = await page.evaluate((selector) => {
    const found = [];
    const panel = document.querySelector(selector);
    const box = panel.getBoundingClientRect();
    const wide = window.innerWidth >= 768;
    if (box.right > window.innerWidth + 0.5 || box.bottom > window.innerHeight + 0.5) found.push('the panel leaves the screen');
    if (wide && Math.abs(box.width - 420) > 1) found.push(`the panel is ${Math.round(box.width)}px wide, expected 420`);
    if (!wide && (box.left > 0.5 || box.top > 0.5 || box.width < window.innerWidth - 1 || box.height < window.innerHeight - 1)) {
      found.push('on a phone the panel does not cover the screen');
    }
    for (const el of panel.querySelectorAll('*')) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || el.closest('.sr-only') || el.closest('svg')) continue;
      if (rect.left < box.left - 0.5 || rect.right > box.right + 0.5) {
        found.push(`"${(el.textContent ?? '').trim().slice(0, 30)}" leaves the panel sideways`);
        break;
      }
    }
    const actions = panel.querySelector('[data-details-actions]').getBoundingClientRect();
    if (actions.bottom > window.innerHeight + 0.5) found.push('the buttons are below the screen');
    const links = [...panel.querySelectorAll('a[data-quote-link]')].map((el) => el.getBoundingClientRect());
    for (const link of links) {
      if (link.height < 40) found.push(`a link button is ${Math.round(link.height)}px tall`);
      if (link.width < 96) found.push(`a link button is ${Math.round(link.width)}px wide`);
    }
    if (window.innerWidth >= 1440) {
      const list = document.getElementById('holdings-list').getBoundingClientRect();
      if (list.right > box.left + 0.5) found.push(`the list runs under the panel (${Math.round(list.right)} > ${Math.round(box.left)})`);
    }
    if (document.documentElement.scrollWidth > window.innerWidth + 1) found.push('the page scrolls sideways');
    return found;
  }, DETAILS);
  if (problems.length > 0) throw new Error(problems.join('; '));
  void viewport;
}

/** With amounts hidden: the public price and percentages stay, the user's own numbers and the cost line go. */
async function detailsRespectHiddenAmounts({ page }) {
  const panel = page.locator(DETAILS);
  const price = (await panel.locator('[data-details-price]').innerText()).trim();
  if (!/\d/.test(price)) throw new Error(`the public price is masked: "${price}"`);
  if ((await panel.locator('[data-cost-line], [data-cost-legend]').count()) > 0) throw new Error('the average cost is still drawn');
  const position = (await panel.locator('section[aria-label="Your position"] dl').innerText()).replace(/\s+/g, ' ');
  const leaked = position.replace(/[+-]?\d+(\.\d+)?%/g, '').match(/\d/);
  if (leaked) throw new Error(`a number of the position is readable: "${position}"`);
}

/** Ask AI takes the panel's place with a question ready (not sent); its back arrow returns to the holding. */
async function askAiSwapsWithDetails({ page, viewport }) {
  const panel = page.locator(DETAILS);
  const drawer = page.getByTestId('ask-ai-drawer');
  await press(viewport, panel.getByRole('button', { name: /^Ask AI about / }));
  await drawer.waitFor({ state: 'visible', timeout: 5000 });
  await panel.waitFor({ state: 'hidden', timeout: 3000 });
  const draft = await drawer.getByRole('textbox', { name: 'Message' }).inputValue();
  if (!/^What should I know about my NWT/.test(draft)) throw new Error(`the question is "${draft}"`);
  if ((await drawer.getByTestId('asked-on').count()) > 0) throw new Error('the question was sent');
  const chip = (await drawer.getByTestId('looking-at').innerText()).replace(/\s+/g, ' ');
  if (!/NWT/.test(chip)) throw new Error(`the chip says "${chip}"`);
  const back = viewport.mobile ? drawer.getByRole('button', { name: 'NWT details' }) : drawer.getByTestId('ask-ai-back');
  await press(viewport, back);
  await panel.waitFor({ state: 'visible', timeout: 3000 });
  await drawer.waitFor({ state: 'hidden', timeout: 3000 });
}

/** The chart is the app's Lightweight Charts one: hovering (a tap on a phone) prints that day's date and price. */
async function chartReadsADay({ page, viewport }) {
  const panel = page.locator(DETAILS);
  const chart = panel.locator('[data-details-chart="ready"] [role="img"]');
  await chart.locator('canvas').first().waitFor({ state: 'visible', timeout: 5000 });
  const box = await chart.boundingBox();
  if (!box || box.width < 200 || box.height < 150) throw new Error(`the chart is ${Math.round(box?.width ?? 0)}x${Math.round(box?.height ?? 0)}`);
  const x = box.x + box.width * 0.4;
  const y = box.y + box.height * 0.5;
  if (viewport.mobile) await page.touchscreen.tap(x, y);
  else await page.mouse.move(x, y);
  const hover = panel.locator('[data-details-hover]');
  await hover.waitFor({ state: 'visible', timeout: 3000 });
  const text = (await hover.locator('xpath=..').innerText()).replace(/\s+/g, ' ');
  if (!/[A-Z][a-z]{2} \d{1,2}, \d{4}/.test(text) || !/\d\.\d{2}/.test(text)) throw new Error(`the hover line says "${text}"`);
  if (!viewport.mobile) await page.mouse.move(box.x - 40, box.y - 40);
}

const linkCount = (expected) =>
  async function quoteLinks({ page }) {
    const panel = page.locator(DETAILS);
    const count = await panel.locator('a[data-quote-link]').count();
    if (count !== expected) throw new Error(`${count} link buttons, expected ${expected}`);
    const note = await panel.locator('[data-no-quote-link]').count();
    if ((expected === 0) !== (note === 1)) throw new Error('the "no public page" line is wrong');
  };

const DETAILS_ROUTE = {
  // The details of one holding: in the place Ask AI uses, on every width, light and dark.
  name: 'portfolio-details',
  path: '/dev/app/portfolio?mockChat=text',
  waitFor: 'text=Value shown',
  steps: [
    openDetails('NWT'),
    { expectVisible: `${DETAILS} >> text=Held in 2 accounts` },
    { expectVisible: `${DETAILS} >> [data-details-chart="ready"]` },
    detailsFit,
    chartReadsADay,
    linkCount(2),
    { screenshot: 'details' },
    askAiSwapsWithDetails,
    closeDetails,
    // Hide amounts, then the same holding again.
    { tap: HIDE_AMOUNTS },
    openDetails('NWT'),
    detailsRespectHiddenAmounts,
    { screenshot: 'details-hidden' },
    closeDetails,
    { tap: SHOW_AMOUNTS },
    // A stock one site has no page for, then a fund with none.
    openDetails('SAHYAEN'),
    linkCount(1),
    detailsFit,
    closeDetails,
    openDetails('INDIGRO'),
    linkCount(0),
    detailsFit,
    { screenshot: 'details-fund' },
    { press: 'Escape', only: 'desktop' },
    { expectHidden: DETAILS, only: 'desktop' },
  ],
};

export const HOLDINGS_REVIEW_ROUTES = [
  DETAILS_ROUTE,
  {
    name: 'portfolio-many',
    path: MANY,
    waitFor: 'text=Value shown',
    steps: [
      { expectNoText: /MF:\d/ },
      { screenshot: 'table' },
      noOverlappingCells,
      chipGroupsShowAtMostFive,
      { screenshot: 'chips' },
      paging,
      groupsKeepTheirTotalsAcrossPages,
      // Group by account type (the API's new field), then back.
      async function groupByAccountType({ page }) {
        await page.getByLabel('Group by').selectOption({ label: 'Account type' });
      },
      { expectUrl: /group=accountType/ },
      { expectVisible: '[data-group="other"]' },
      { expectNoText: /^Manual$/ },
      { screenshot: 'by-account-type' },
      // Tiles are paged and measured too.
      { tap: 'role=radiogroup[name="View"] >> role=radio[name="Tiles"]' },
      { expectVisible: '[data-testid="pagination-range"]' },
      tilesDoNotOverlap,
      { screenshot: 'tiles' },
      { tap: 'role=radiogroup[name="View"] >> role=radio[name="Table"]' },
      linesAndNames,
      { screenshot: 'funds' },
      { scroll: 'bottom' },
    ],
  },
  {
    // An older server: no price keys, no sparklines endpoint (404). No lines, no errors, the rest works.
    name: 'portfolio-old-server',
    path: '/dev/app/portfolio?scenario=plain',
    waitFor: 'text=Value shown',
    steps: [
      { expectHidden: 'svg[data-sparkline]' },
      { expectNoText: '1 year' },
      async function noAccountTypeGrouping({ page }) {
        const options = await page.getByLabel('Group by').locator('option').allTextContents();
        if (options.some((option) => option.trim() === 'Account type')) throw new Error('Group by offers Account type');
      },
      { expectText: /Showing 1 to 14 of 14/ },
      { expectHidden: 'role=button[name="Next page"]' },
      async function oldServerHasNoOverlap({ page }) {
        await assertNoOverlap(page, 'older response');
        await assertSelectsFit(page, 'older response');
      },
    ],
  },
  {
    // Overview: price lines in Movers and Largest holdings, funds by name.
    name: 'overview-many-lines',
    path: '/dev/app/overview?scenario=many',
    waitFor: '[data-testid="overview-headline"]',
    steps: [
      { scroll: '[data-mover-line]' },
      { expectVisible: '[data-mover-line] svg[data-sparkline]' },
      { expectNoText: /MF:\d/ },
      linesHaveRoom,
      { screenshot: 'lines' },
      { tap: 'role=radiogroup[name="Holdings view"] >> role=radio[name="Largest"]' },
      { expectVisible: '[data-largest-line] svg[data-sparkline]', only: 'desktop' },
      linesHaveRoom,
      { screenshot: 'lines-largest' },
    ],
  },
];
