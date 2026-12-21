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
    steps: [{ scroll: 'bottom' }],
  },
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
