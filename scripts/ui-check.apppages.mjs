/**
 * `ui:check` steps for Connections, Ask AI (drawer and full chat page) and Settings (kept apart from
 * ui-check.routes.mjs so other pages' steps do not collide with these).
 * See ui-check.routes.mjs for the step vocabulary.
 */

const isMobile = (viewport) => viewport.mobile;

/** Tap on touch screens, click otherwise. */
async function press(page, viewport, locator) {
  const target = typeof locator === 'string' ? page.locator(locator).first() : locator;
  await target.scrollIntoViewIfNeeded({ timeout: 5000 });
  if (isMobile(viewport)) await target.tap({ timeout: 5000 });
  else await target.click({ timeout: 5000 });
}

/** The element is inside the visible viewport (not under the header or the bottom bar). */
async function assertInView(page, locator, label, options = {}) {
  // Scrolling may still be settling: try for up to 2 seconds.
  let lastError;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      await assertInViewNow(page, locator, label, options);
      return;
    } catch (error) {
      lastError = error;
      await page.waitForTimeout(200);
    }
  }
  throw lastError;
}

async function assertInViewNow(page, locator, label, { bottomBar = 0 } = {}) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${label}: not rendered`);
  const { width, height } = page.viewportSize();
  if (box.x < -0.5 || box.x + box.width > width + 0.5) throw new Error(`${label}: outside the screen sideways`);
  if (box.y < 0 || box.y + box.height > height - bottomBar + 0.5) {
    throw new Error(`${label}: outside the visible area (y ${Math.round(box.y)}..${Math.round(box.y + box.height)} of ${height - bottomBar})`);
  }
}

const BOTTOM_BAR = 80;

/**
 * Screenshot of what is on screen (not the full page), for dialogs, drawers and
 * anything fixed: full-page screenshots draw those in the wrong place.
 */
const view = (name) =>
  async function viewportScreenshot({ page, viewport, theme }) {
    await page.screenshot({
      path: `ui-check-output/view-${name}-${viewport.name}-${theme}.png`,
      fullPage: false,
      animations: 'disabled',
    });
  };

// ------------------------------------------------------------------ Settings

const dialog = (page) => page.getByRole('dialog', { name: 'Delete your account and data?' });

async function openDeleteDialog({ page, viewport }) {
  await press(page, viewport, page.getByRole('button', { name: 'Delete account' }));
  await dialog(page).waitFor({ state: 'visible', timeout: 5000 });
}

/** The dialog fits the screen, scrolls inside itself, and the page behind does not move. */
async function deleteDialogFits({ page, viewport }) {
  const panel = dialog(page);
  const box = await panel.boundingBox();
  const { width, height } = page.viewportSize();
  if (box.x < 0 || box.x + box.width > width + 0.5) throw new Error(`dialog is wider than the screen (${Math.round(box.width)} of ${width})`);
  if (box.y < 0 || box.y + box.height > height + 0.5) throw new Error(`dialog is taller than the screen (${Math.round(box.height)} of ${height})`);
  const bodyOverflow = await page.evaluate(() => getComputedStyle(document.body).overflow);
  if (bodyOverflow !== 'hidden') throw new Error('the page behind the dialog can still scroll');
  // Every control can be brought into view inside the dialog.
  const last = panel.getByRole('button', { name: 'Delete everything' });
  await last.scrollIntoViewIfNeeded();
  await assertInView(page, last, '"Delete everything"');
  const before = await page.evaluate(() => window.scrollY);
  await panel.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  const after = await page.evaluate(() => window.scrollY);
  if (before !== after) throw new Error('scrolling the dialog moved the page');
  await panel.evaluate((node) => node.scrollTo(0, 0));
  if (isMobile(viewport)) {
    for (const name of ['Keep my account', 'Privacy concerns']) {
      const b = await panel.getByRole('button', { name }).boundingBox();
      if (b.height < 40) throw new Error(`"${name}" is ${Math.round(b.height)}px tall`);
    }
  }
}

/** Tab and Shift+Tab never leave the dialog. */
async function deleteDialogTrapsFocus({ page }) {
  const inside = () => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
  for (let i = 0; i < 16; i += 1) {
    await page.keyboard.press('Tab');
    if (!(await inside())) throw new Error(`focus left the dialog after ${i + 1} Tab presses`);
  }
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Shift+Tab');
    if (!(await inside())) throw new Error('focus left the dialog on Shift+Tab');
  }
}

async function sectionNavJumps({ page, viewport }) {
  const nav = page.locator(isMobile(viewport) ? '[data-testid="settings-nav-compact"]' : '[data-testid="settings-nav"]');
  await nav.waitFor({ state: 'visible', timeout: 5000 });
  const link = nav.getByRole('link', { name: 'Data and privacy' });
  await link.scrollIntoViewIfNeeded();
  await press(page, viewport, link);
  await page.waitForTimeout(250);
  const heading = page.getByRole('heading', { name: 'Data and privacy' });
  await assertInView(page, heading, 'Data and privacy heading', { bottomBar: isMobile(viewport) ? BOTTOM_BAR : 0 });
  const current = await nav.locator('[aria-current="true"]').innerText();
  if (!/Data and privacy/.test(current)) throw new Error(`nav marks "${current.trim()}" as current`);
  // The nav itself stays reachable after the jump.
  await assertInView(page, nav.getByRole('link', { name: 'Data and privacy' }), 'section nav after the jump');
  await press(page, viewport, nav.getByRole('link', { name: 'Profile' }));
  await page.waitForTimeout(250);
}

export const SETTINGS_STEPS = [
  { expectText: 'Alex Morgan' },
  sectionNavJumps,
  view('settings-nav'),

  // Appearance: theme segments and the hide-amounts switch.
  { tap: 'role=radio[name="Dark"]' },
  { expectVisible: 'role=radio[name="Dark"][checked]' },
  { tap: 'role=radio[name="Light"]' },
  { expectVisible: 'role=radio[name="Light"][checked]' },
  { tap: 'role=radio[name="System"]' },
  { tap: 'role=switch[name="Hide amounts"]' },
  { expectVisible: 'role=switch[name="Hide amounts"][checked]' },
  { tap: 'role=switch[name="Hide amounts"]' },
  // Currency.
  { tap: 'role=radio[name=/USD/]' },
  { expectVisible: 'role=radio[name=/USD/][checked]' },
  { tap: 'role=radio[name=/CAD/]' },

  // Muted insights: friendly names, a humanized unknown kind, turn one back on, restore dismissed.
  { scroll: 'role=heading[name="Muted insights"]' },
  { expectText: 'Upcoming renewals' },
  { expectText: 'Foreign transaction fees' },
  { expectText: 'Weekend spend spike' },
  { screenshot: 'muted' },
  { tap: 'role=button[name="Show Upcoming renewals again"]' },
  { expectHidden: 'role=button[name="Show Upcoming renewals again"]' },
  { tap: 'role=button[name="Restore dismissed insights"]' },
  { expectText: 'Restored 2 insights.' },

  // Download my data.
  { scroll: 'role=heading[name="Data and privacy"]' },
  async function downloadsMyData({ page, viewport }) {
    const waitForDownload = page.waitForEvent('download', { timeout: 8000 });
    await press(page, viewport, page.getByRole('button', { name: 'Download' }));
    const download = await waitForDownload;
    const name = download.suggestedFilename();
    if (!/^capitalpulse-export-\d{4}-\d{2}-\d{2}\.json$/.test(name)) throw new Error(`downloaded "${name}"`);
  },
  { expectText: 'Your download has started.' },

  // Delete dialog: opens, fits, traps focus, closes three ways, nothing sent.
  { scroll: 'bottom' },
  async function lastControlIsAboveTheBottomBar({ page, viewport }) {
    const button = page.getByRole('button', { name: 'Delete account' });
    await button.scrollIntoViewIfNeeded();
    await assertInView(page, button, '"Delete account"', { bottomBar: isMobile(viewport) ? BOTTOM_BAR : 0 });
  },
  openDeleteDialog,
  deleteDialogFits,
  view('settings-delete-dialog'),
  deleteDialogTrapsFocus,
  { press: 'Escape' },
  { expectHidden: 'role=dialog' },
  async function focusReturnsToTheButton({ page }) {
    const label = await page.evaluate(() => document.activeElement?.textContent?.trim());
    if (label !== 'Delete account') throw new Error(`focus went to "${label}"`);
  },
  openDeleteDialog,
  { tap: 'role=button[name="Keep my account"]' },
  { expectHidden: 'role=dialog' },

  // Reason chip, comment counter, typed confirmation, then delete.
  openDeleteDialog,
  async function deleteButtonNeedsTheWord({ page, viewport }) {
    const panel = dialog(page);
    const confirm = panel.getByRole('button', { name: 'Delete everything' });
    if (!(await confirm.isDisabled())) throw new Error('"Delete everything" is enabled before typing');
    await press(page, viewport, panel.getByRole('button', { name: 'Numbers looked wrong' }));
    if ((await panel.getByRole('button', { name: 'Numbers looked wrong' }).getAttribute('aria-pressed')) !== 'true') {
      throw new Error('the reason chip did not turn on');
    }
    await panel.getByRole('textbox', { name: /Anything else/ }).fill('Sample feedback');
    await panel.getByText('15 / 500').waitFor({ state: 'visible', timeout: 3000 });
    const box = panel.getByRole('textbox', { name: /Type DELETE to confirm/ });
    await box.fill('delete');
    if (!(await confirm.isDisabled())) throw new Error('"Delete everything" accepts lower case');
    await box.fill('DELETE');
    if (await confirm.isDisabled()) throw new Error('"Delete everything" stays disabled after typing DELETE');
    await confirm.scrollIntoViewIfNeeded();
    await assertInView(page, confirm, '"Delete everything"');
  },
  view('settings-delete-dialog-ready'),
  async function deletesAndLeaves({ page, viewport }) {
    const panel = dialog(page);
    await press(page, viewport, panel.getByRole('button', { name: 'Delete everything' }));
    // While the request runs the dialog cannot be closed.
    await panel.getByText('Deleting…').waitFor({ state: 'visible', timeout: 3000 });
    await page.keyboard.press('Escape');
    if (!(await panel.isVisible())) throw new Error('Escape closed the dialog while deleting');
    if (!(await panel.getByRole('button', { name: 'Keep my account' }).isDisabled())) {
      throw new Error('"Keep my account" is enabled while deleting');
    }
    await page.locator('[data-testid="account-deleted-notice"]').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForURL((url) => !url.pathname.includes('/settings'), { timeout: 5000 });
  },
  { expectText: 'Your account and data were deleted.' },
  view('settings-deleted'),
  { tap: '[data-testid="account-deleted-notice"] >> role=button[name="Dismiss"]' },
  { expectHidden: '[data-testid="account-deleted-notice"]' },
];

/** Delete fails (503 / 404 / 500): the dialog stays open and says nothing was deleted. */
const deleteFailureSteps = (expected) => [
  { scroll: 'bottom' },
  openDeleteDialog,
  async function typeAndConfirm({ page, viewport }) {
    const panel = dialog(page);
    await panel.getByRole('textbox', { name: /Type DELETE to confirm/ }).fill('DELETE');
    await press(page, viewport, panel.getByRole('button', { name: 'Delete everything' }));
  },
  { expectVisible: 'role=dialog >> role=alert' },
  { expectText: expected },
  async function dialogStaysUsable({ page }) {
    const panel = dialog(page);
    if (!(await panel.isVisible())) throw new Error('the dialog closed after a failed delete');
    if (await panel.getByRole('button', { name: 'Delete everything' }).isDisabled()) {
      throw new Error('"Delete everything" is stuck disabled after the error');
    }
    if (page.url().includes('/settings') === false) throw new Error('left Settings after a failed delete');
  },
  view('settings-delete-error'),
  { tap: 'role=button[name="Keep my account"]' },
  { expectHidden: 'role=dialog' },
];

const ignoreStatus = (status) => [new RegExp(`Failed to load resource: the server responded with a status of ${status}`)];

export const SETTINGS_EXTRA_ROUTES = [
  {
    name: 'settings-delete-unavailable',
    path: '/dev/app/settings?scenario=delete-unavailable',
    ignoreConsole: ignoreStatus(503),
    steps: deleteFailureSteps('Nothing was deleted. Please try again later.'),
  },
  {
    name: 'settings-not-deployed',
    path: '/dev/app/settings?scenario=delete-missing',
    ignoreConsole: ignoreStatus(404),
    steps: [
      // Nothing muted: the empty state.
      { scroll: 'role=heading[name="Muted insights"]' },
      { expectVisible: '[data-testid="muted-insights-empty"]' },
      ...deleteFailureSteps('Account deletion is not available yet. Nothing was deleted.'),
    ],
  },
  {
    name: 'settings-export-missing',
    path: '/dev/app/settings?scenario=export-missing',
    ignoreConsole: ignoreStatus(404),
    steps: [
      { scroll: 'role=heading[name="Data and privacy"]' },
      { tap: 'role=button[name="Download"]' },
      { expectText: 'The data download is not available yet.' },
      { screenshot: 'export-error' },
    ],
  },
];

// --------------------------------------------------------------- Connections

const investments = (page) => page.locator('[data-testid="bucket-investments"]');
const spending = (page) => page.locator('[data-testid="bucket-spending"]');

export const CONNECTIONS_STEPS = [
  // Summary strip, computed from the rows below it.
  { expectVisible: '[data-testid="connections-summary"]' },
  async function summaryMatchesTheRows({ page }) {
    const strip = page.locator('[data-testid="connections-summary"]');
    await strip.getByText('Needs you').waitFor({ state: 'visible', timeout: 8000 });
    const text = (await strip.innerText()).replace(/\s+/g, ' ');
    for (const expected of ['Connected', 'Accounts', 'Last sync', 'Needs you', ' of ']) {
      if (!text.includes(expected)) throw new Error(`summary lacks "${expected}": ${text}`);
    }
    const rows = await page.locator('table tbody tr:not([data-testid="cas-card"]) button[aria-expanded]').count() +
      (await page.locator('[data-testid="cas-card"]').filter({ hasNotText: 'Set up' }).count());
    const match = text.match(/(\d+) of (\d+)/);
    if (!match || Number(match[2]) !== rows) throw new Error(`summary counts ${match?.[2]} connections, the tables show ${rows}`);
  },
  // Row names and row buttons are comfortable to tap on a phone.
  async function rowTargetsAreTappable({ page, viewport }) {
    if (!isMobile(viewport)) return;
    const names = page.locator('table tbody tr button[aria-expanded]');
    for (let i = 0; i < (await names.count()); i += 1) {
      const box = await names.nth(i).boundingBox();
      if (box.height < 40) throw new Error(`row name "${await names.nth(i).innerText()}" is ${Math.round(box.height)}px tall`);
    }
    const reconnect = page.getByRole('button', { name: 'Reconnect' });
    for (let i = 0; i < (await reconnect.count()); i += 1) {
      const box = await reconnect.nth(i).boundingBox();
      if (box && box.height < 40) throw new Error(`Reconnect is ${Math.round(box.height)}px tall`);
    }
  },
  // Expand a row by its name, see its accounts and actions, collapse it.
  async function expandAndCollapseARow({ page, viewport }) {
    const name = investments(page).locator('button[aria-expanded="false"]').first();
    const label = (await name.innerText()).trim();
    await press(page, viewport, name);
    const opened = investments(page).getByRole('button', { name: label, exact: true });
    if ((await opened.getAttribute('aria-expanded')) !== 'true') throw new Error(`"${label}" did not open`);
    await investments(page).getByRole('button', { name: 'Disconnect' }).first().waitFor({ state: 'visible', timeout: 3000 });
    await page.screenshot({ path: `ui-check-output/view-connections-row-open-${viewport.name}.png` }).catch(() => {});
    await press(page, viewport, opened);
    if ((await opened.getAttribute('aria-expanded')) !== 'false') throw new Error(`"${label}" did not close`);
  },
  // Tapping anywhere on the row also opens it (the chevron side).
  async function rowTapOpensIt({ page, viewport }) {
    const row = spending(page).locator('tbody tr').first();
    const chevronCell = row.locator('td').last();
    await press(page, viewport, chevronCell);
    if ((await row.locator('button[aria-expanded]').first().getAttribute('aria-expanded')) !== 'true') {
      throw new Error('tapping the row did not open it');
    }
    await press(page, viewport, chevronCell);
  },
  // Inline Reconnect on the disconnected row reuses Add connection.
  async function reconnectOpensAddConnection({ page, viewport }) {
    const reconnect = spending(page).getByRole('button', { name: 'Reconnect' }).first();
    await press(page, viewport, reconnect);
    const modal = page.getByRole('dialog').first();
    await modal.waitFor({ state: 'visible', timeout: 5000 });
    const box = await modal.boundingBox();
    const { width, height } = page.viewportSize();
    if (box.width > width + 0.5 || box.height > height + 0.5) throw new Error('Add connection does not fit the screen');
    await press(page, viewport, modal.getByRole('button', { name: 'Close' }));
    await modal.waitFor({ state: 'hidden', timeout: 5000 });
  },
  // Section actions.
  { tap: 'role=button[name="Sync holdings"]' },
  { expectText: 'Synced' },
  { tap: 'role=button[name="Dismiss"]' },
  { tap: 'role=button[name="Add connection"]' },
  { expectVisible: 'role=dialog' },
  view('connections-add'),
  { tap: 'role=dialog >> role=button[name="Close"]' },
  { expectHidden: 'role=dialog' },
  // Bottom of the page is reachable above the bottom bar.
  { scroll: 'bottom' },
  async function lastRowIsAboveTheBottomBar({ page, viewport }) {
    const last = spending(page).locator('button[aria-expanded]').last();
    await assertInView(page, last, 'last connection row', { bottomBar: isMobile(viewport) ? BOTTOM_BAR : 0 });
    await press(page, viewport, last);
    await press(page, viewport, last);
  },
];

export const CONNECTIONS_EXTRA_ROUTES = [
  {
    name: 'connections-empty',
    path: '/dev/app/connections?scenario=empty',
    steps: [
      { expectVisible: '[data-testid="connections-summary"]' },
      { expectText: 'Nothing connected yet' },
    ],
  },
];

// -------------------------------------------------------------------- Ask AI

const composer = (page) => page.getByRole('textbox', { name: 'Message' });

/** The chat fills the screen: the page itself never scrolls, the message list does. */
async function chatFitsTheScreen({ page, viewport }) {
  const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  if (overflow > 1) throw new Error(`the chat page scrolls by ${overflow}px`);
  await assertInView(page, composer(page), 'composer', { bottomBar: isMobile(viewport) ? 52 : 0 });
  const send = page.getByRole('button', { name: /Send message|Stop generating/ });
  await assertInView(page, send, 'Send button', { bottomBar: isMobile(viewport) ? 52 : 0 });
  if (isMobile(viewport)) {
    // Nothing of the composer is under the fixed bottom bar.
    const bar = await page.locator('nav.fixed.bottom-0').boundingBox();
    const box = await composer(page).boundingBox();
    if (bar && box.y + box.height > bar.y + 0.5) throw new Error('the composer is under the bottom bar');
  }
}

async function conversationListIsReachable({ page, viewport }) {
  if (isMobile(viewport)) {
    await press(page, viewport, page.getByRole('button', { name: 'Open conversations' }));
    const drawer = page.getByRole('dialog', { name: 'Conversations' });
    await drawer.waitFor({ state: 'visible', timeout: 5000 });
    for (const group of ['Today', 'Earlier this week', 'Older']) {
      await drawer.getByRole('heading', { name: group }).waitFor({ state: 'visible', timeout: 3000 });
    }
    const box = await drawer.boundingBox();
    if (box.width > page.viewportSize().width) throw new Error('the drawer is wider than the screen');
    await page.screenshot({ path: `ui-check-output/view-chat-drawer-${viewport.name}.png` }).catch(() => {});
    // Tab stays inside the drawer.
    for (let i = 0; i < 14; i += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
      if (!inside) throw new Error('focus left the conversations drawer');
    }
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden', timeout: 3000 });
    // Open again and pick a conversation: the drawer closes and the conversation loads.
    await press(page, viewport, page.getByRole('button', { name: 'Open conversations' }));
    await drawer.waitFor({ state: 'visible', timeout: 5000 });
    await press(page, viewport, drawer.locator('ul button[aria-current], ul li button.flex-1').first());
    await drawer.waitFor({ state: 'hidden', timeout: 5000 });
  } else {
    const nav = page.getByRole('navigation', { name: 'Conversations' });
    for (const group of ['Today', 'Earlier this week', 'Older']) {
      await nav.getByRole('heading', { name: group }).waitFor({ state: 'visible', timeout: 5000 });
    }
    await nav.locator('ul li button.flex-1').first().click();
  }
  await page.waitForTimeout(500);
}

async function sendAndGetAReply({ page, viewport }) {
  if (isMobile(viewport)) {
    await press(page, viewport, page.getByRole('button', { name: 'Open conversations' }));
    const drawer = page.getByRole('dialog', { name: 'Conversations' });
    await press(page, viewport, drawer.getByRole('button', { name: 'New chat' }));
    await drawer.waitFor({ state: 'hidden', timeout: 3000 });
  } else {
    await page.getByRole('navigation', { name: 'Conversations' }).getByRole('button', { name: 'New chat' }).click();
  }
  await composer(page).fill('How is my portfolio doing?');
  await press(page, viewport, page.getByRole('button', { name: 'Send message' }));
  await page.getByText('Suggested follow-ups').waitFor({ state: 'visible', timeout: 15000 });
  const bubble = page.getByText('How is my portfolio doing?').locator('visible=true').first();
  await bubble.waitFor({ state: 'visible', timeout: 3000 });
}

async function followUpChipSends({ page, viewport }) {
  const chip = page.locator('[aria-labelledby] > button').filter({ hasText: /\?|Show/ }).last();
  const text = (await chip.innerText()).trim();
  if (isMobile(viewport)) {
    const box = await chip.boundingBox();
    if (box.height < 40) throw new Error(`follow-up chip is ${Math.round(box.height)}px tall`);
  }
  await press(page, viewport, chip);
  await page.getByText(text).locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });
  await page.getByText('Suggested follow-ups').waitFor({ state: 'visible', timeout: 15000 });
}

export const CHAT_STEPS = [
  chatFitsTheScreen,
  conversationListIsReachable,
  sendAndGetAReply,
  view('chat-reply'),
  followUpChipSends,
  chatFitsTheScreen,
  // A long message keeps the composer usable.
  async function longDraftKeepsTheComposerInView({ page, viewport }) {
    await composer(page).fill('A longer question that wraps onto more than one line on a phone screen, to check the composer. '.repeat(3));
    await chatFitsTheScreen({ page, viewport });
    await composer(page).fill('');
  },
];

const SHOW = 'role=button[name="Show amounts"] >> visible=true';
const HIDE = 'role=button[name="Hide amounts"] >> visible=true';

const chartRoute = (name, scenario, question, expectations) => ({
  name,
  path: `/dev/app/chat?scenario=${scenario}`,
  steps: [
    async function askForAChart({ page, viewport }) {
      await composer(page).fill(question);
      await press(page, viewport, page.getByRole('button', { name: 'Send message' }));
      await page.locator('figure').first().waitFor({ state: 'visible', timeout: 15000 });
      await page.getByText('Suggested follow-ups').waitFor({ state: 'visible', timeout: 15000 });
    },
    ...expectations,
    view(`${name}`),
    // Chart cards mask amounts with hide-amounts on.
    { tap: HIDE },
    async function chartMasksAmounts({ page }) {
      const text = await page.locator('figure').first().innerText();
      if (!text.includes('••••')) throw new Error('the chart card shows no masked amount');
      if (/[$₹]\s?\d/.test(text)) throw new Error(`the chart card still shows an amount: ${text.match(/[$₹]\s?[\d,.]+/)?.[0]}`);
    },
    view(`${name}-hidden`),
    { tap: SHOW },
    chatFitsTheScreen,
  ],
});

// ------------------------------------------------------------ Ask AI drawer

const askAiDrawer = (page) => page.getByTestId('ask-ai-drawer');
const DISCLAIMER = 'AI can make mistakes. Not financial advice.';

/** Ask AI in the top bar (bottom bar on a phone) opens the drawer over or beside the page. */
async function openAskAi({ page, viewport }) {
  const nav = page.getByRole('navigation', { name: isMobile(viewport) ? 'Pages' : 'Main' });
  await press(page, viewport, nav.getByRole('button', { name: 'Ask AI' }));
  await askAiDrawer(page).waitFor({ state: 'visible', timeout: 5000 });
}

async function drawerFitsBesideThePage({ page, viewport }) {
  const drawer = askAiDrawer(page);
  const box = await drawer.boundingBox();
  const { width, height } = page.viewportSize();
  if (isMobile(viewport)) {
    if (box.width < width - 1 || box.height < height - 1) throw new Error('on a phone the drawer should fill the screen');
  } else {
    if (Math.abs(box.width - 420) > 1) throw new Error(`the drawer is ${Math.round(box.width)}px wide, not 420`);
    if (width >= 1440) {
      // Docked: nothing of the page is under the drawer.
      const right = await page.evaluate(() => {
        const edges = [...document.querySelectorAll('main, [data-testid="purchase-chips"], h1')].map((node) => node.getBoundingClientRect().right);
        return Math.max(0, ...edges);
      });
      if (right > box.x + 1) throw new Error(`the page reaches ${Math.round(right)}px, under the docked drawer at ${Math.round(box.x)}px`);
    }
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) throw new Error(`the page scrolls sideways by ${overflow}px with the drawer open`);
  const note = drawer.getByTestId('chat-disclaimer');
  if ((await note.innerText()).trim() !== DISCLAIMER) throw new Error('the disclaimer wording changed');
  await assertInView(page, note, 'disclaimer');
  await assertInView(page, drawer.getByRole('textbox', { name: 'Message' }), 'drawer composer');
}

async function chipFollowsThePage({ page, viewport }) {
  const chip = askAiDrawer(page).getByTestId('looking-at');
  const text = (await chip.innerText()).replace(/\s+/g, ' ');
  if (!/Looking at Spending · Activity · This month/.test(text)) throw new Error(`the chip says "${text}"`);
  await press(page, viewport, chip.getByRole('button', { name: 'Don’t use' }));
  await chip.getByText('Not using what you have open').waitFor({ state: 'visible', timeout: 3000 });
  await press(page, viewport, chip.getByRole('button', { name: 'Use it' }));
}

async function questionKeepsItsContext({ page, viewport }) {
  const drawer = askAiDrawer(page);
  await drawer.getByRole('textbox', { name: 'Message' }).fill('Where did most of it go?');
  await press(page, viewport, drawer.getByRole('button', { name: 'Send message' }));
  await drawer.getByText('Suggested follow-ups').waitFor({ state: 'visible', timeout: 15000 });
  const asked = (await drawer.getByTestId('asked-on').first().innerText()).replace(/\s+/g, ' ');
  if (!asked.startsWith('Asked on Spending · Activity · This month')) throw new Error(`the question is labelled "${asked}"`);
}

/** Moving to another page keeps the conversation and the unsent draft; the chip changes. */
async function chatSurvivesAPageMove({ page, viewport }) {
  const drawer = askAiDrawer(page);
  await drawer.getByRole('textbox', { name: 'Message' }).fill('And compared with');
  if (isMobile(viewport)) {
    await press(page, viewport, drawer.getByRole('button', { name: 'Spending' }));
    await drawer.waitFor({ state: 'hidden', timeout: 3000 });
    await press(page, viewport, page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Holdings' }));
    await page.getByRole('heading', { name: 'Holdings', level: 1 }).waitFor({ state: 'visible', timeout: 10000 });
    await openAskAi({ page, viewport });
  } else {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Holdings' }).click();
    await page.getByRole('heading', { name: 'Holdings', level: 1 }).waitFor({ state: 'visible', timeout: 10000 });
  }
  const value = await drawer.getByRole('textbox', { name: 'Message' }).inputValue();
  if (value !== 'And compared with') throw new Error(`the draft became "${value}"`);
  await drawer.getByText('Where did most of it go?').first().waitFor({ state: 'visible', timeout: 3000 });
  const chip = (await drawer.getByTestId('looking-at').innerText()).replace(/\s+/g, ' ');
  if (!/Looking at Holdings/.test(chip)) throw new Error(`after moving, the chip says "${chip}"`);
}

/** The expand button goes to the full chat page with the same conversation and draft. */
async function expandOpensTheFullPage({ page, viewport }) {
  await press(page, viewport, askAiDrawer(page).getByRole('button', { name: 'Open the full chat page' }));
  await page.waitForURL(/\/chat/, { timeout: 5000 });
  await askAiDrawer(page).waitFor({ state: 'hidden', timeout: 3000 });
  await page.getByText('Where did most of it go?').locator('visible=true').first().waitFor({ state: 'visible', timeout: 5000 });
  const value = await composer(page).inputValue();
  if (value !== 'And compared with') throw new Error(`on the full page the draft is "${value}"`);
  const note = page.getByTestId('chat-disclaimer');
  if ((await note.innerText()).trim() !== DISCLAIMER) throw new Error('the disclaimer is missing on the full chat page');
  await assertInView(page, note, 'disclaimer', { bottomBar: isMobile(viewport) ? 52 : 0 });
}

export const ASK_AI_ROUTE = {
  name: 'ask-ai',
  path: '/dev/app/spending?mockChat=text',
  steps: [
    openAskAi,
    drawerFitsBesideThePage,
    chipFollowsThePage,
    view('ask-ai-open'),
    questionKeepsItsContext,
    view('ask-ai-reply'),
    chatSurvivesAPageMove,
    expandOpensTheFullPage,
  ],
};

export const CHAT_EXTRA_ROUTES = [
  chartRoute('chat-chart-pie', 'chartPie', 'Show my allocation by sector', [
    async function legendUsesDataColoursAndIcons({ page }) {
      const markers = page.locator('figure li [data-slot]');
      const count = await markers.count();
      if (count < 2) throw new Error(`expected sector markers in the legend, found ${count}`);
      const slots = await markers.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-slot')));
      if (new Set(slots).size < Math.min(count, 2)) throw new Error(`legend slots are not distinct: ${slots.join(',')}`);
    },
  ]),
  chartRoute('chat-chart-bar', 'chartBar', 'Show my top holdings', []),
  // Spending charts: merchants with the earlier period under each, then upright month bars.
  chartRoute('chat-chart-spending', 'chartSpending', 'Why is Dining up?', [
    async function spendingChartsShowTheComparisonAndMonths({ page }) {
      const figures = page.locator('figure');
      await figures.nth(1).waitFor({ state: 'visible', timeout: 15000 });
      const merchants = await figures.nth(0).innerText();
      if (!/before/.test(merchants)) throw new Error('the merchant chart does not show the earlier period');
      if (!/Nothing before/.test(merchants)) throw new Error('a new merchant is not marked as new');
      const months = await figures.nth(1).innerText();
      if (!/Dec/.test(months)) throw new Error('the month chart does not name its months');
      if (await figures.nth(0).getByLabel('Currency').count()) throw new Error('a spending chart offers a currency switch');
    },
    // Follow-ups after a spending answer stay on spending.
    { expectText: 'Which merchants make up most of it?' },
    { expectNoText: 'Show this in another currency' },
  ]),
];

/** The same answer inside the drawer, beside the Spending page. */
export const ASK_AI_SPENDING_ROUTE = {
  name: 'ask-ai-spending',
  path: '/dev/app/spending?mockChat=chartSpending',
  steps: [
    openAskAi,
    async function askWhyACategoryIsUp({ page, viewport }) {
      const drawer = askAiDrawer(page);
      await drawer.getByRole('textbox', { name: 'Message' }).fill('Why is Dining up?');
      await press(page, viewport, drawer.getByRole('button', { name: 'Send message' }));
      await drawer.locator('figure').nth(1).waitFor({ state: 'visible', timeout: 15000 });
      await drawer.getByText('Suggested follow-ups').waitFor({ state: 'visible', timeout: 15000 });
      const overflow = await drawer.evaluate((node) => node.scrollWidth - node.clientWidth);
      if (overflow > 1) throw new Error(`the drawer scrolls sideways by ${overflow}px with spending charts in it`);
    },
    view('ask-ai-spending'),
  ],
};

/** No text of a chart card is cut off or squeezed to nothing, whatever the chart kind. */
async function chartsAreReadableInTheDrawer({ page }) {
  const problems = await askAiDrawer(page).evaluate((drawer) => {
    const found = [];
    for (const figure of drawer.querySelectorAll('figure')) {
      const edge = figure.getBoundingClientRect().right;
      for (const node of figure.querySelectorAll('h3, p, span, option, td, button')) {
        const text = node.textContent.trim();
        if (!text || node.children.length > 0 || node.closest('.sr-only, option')) continue;
        const box = node.getBoundingClientRect();
        if (box.width < 8 && text.length > 1) found.push(`"${text}" has no room`);
        if (box.right > edge + 1) found.push(`"${text}" is cut off on the right`);
      }
      for (const select of figure.querySelectorAll('select')) {
        const style = getComputedStyle(select);
        if (style.appearance !== 'none' || style.backgroundImage !== 'none' && parseFloat(style.paddingRight) < 28) {
          found.push('the dropdown arrow can cover its text');
        }
      }
    }
    return found;
  });
  if (problems.length) throw new Error(problems.slice(0, 5).join('; '));
}

/** While an answer streams, one small scroll up holds the list where the reader put it. */
async function scrollingUpWhileStreamingHolds({ page, viewport }) {
  if (isMobile(viewport)) return; // No wheel on a phone; touch is covered by the unit tests.
  const drawer = askAiDrawer(page);
  const list = drawer.locator('.overflow-y-auto').first();
  const top = () => list.evaluate((node) => node.scrollTop);
  const height = () => list.evaluate((node) => node.scrollHeight);
  await drawer.getByRole('textbox', { name: 'Message' }).fill('And once more');
  await drawer.getByRole('button', { name: 'Send message' }).click();
  await drawer.getByRole('button', { name: 'Stop generating' }).waitFor({ state: 'visible', timeout: 5000 });
  await list.hover();
  await page.mouse.wheel(0, -40);
  await page.waitForTimeout(150);
  const held = await top();
  const before = await height();
  await drawer.getByRole('button', { name: 'Stop generating' }).waitFor({ state: 'hidden', timeout: 15000 });
  await page.waitForTimeout(200);
  if ((await height()) <= before) throw new Error('the answer did not grow after the scroll, so this proves nothing');
  const after = await top();
  if (Math.abs(after - held) > 2) throw new Error(`the list jumped from ${Math.round(held)} to ${Math.round(after)} while streaming`);
}

/** Every chart kind the chat can draw, at the drawer's width. */
export const ASK_AI_CHART_ROUTES = [
  ['pie', 'chartPie'],
  ['bar', 'chartBar'],
  ['line', 'chart'],
  ['benchmark', 'chartBenchmark'],
  ['inr', 'chartInrLarge'],
  ['multi', 'chartMulti'],
  ['spending', 'chartSpending'],
].map(([id, scenario]) => ({
  name: `ask-ai-chart-${id}`,
  path: `/dev/app/spending?mockChat=${scenario}`,
  steps: [
    openAskAi,
    async function askForTheChart({ page, viewport }) {
      const drawer = askAiDrawer(page);
      await drawer.getByRole('textbox', { name: 'Message' }).fill('Show me the chart');
      await press(page, viewport, drawer.getByRole('button', { name: 'Send message' }));
      await drawer.locator('figure').first().waitFor({ state: 'visible', timeout: 15000 });
      await drawer.getByText('Suggested follow-ups').waitFor({ state: 'visible', timeout: 15000 });
    },
    chartsAreReadableInTheDrawer,
    view(`ask-ai-chart-${id}`),
    ...(id === 'multi' ? [scrollingUpWhileStreamingHolds] : []),
  ],
}));
