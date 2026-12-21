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
  {
    name: 'portfolio',
    path: '/dev/app/portfolio',
    steps: [{ scroll: 'bottom' }, { scroll: 'top' }],
  },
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
  // ---- Public pages (home, privacy, sign-in, sign-up) -------------------------------------
  {
    name: 'home',
    path: '/dev/app/home',
    steps: [
      { expectNoText: 'Plaid' },
      { expectVisible: 'role=region[name="Connects to"]' },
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
      { tap: 'role=contentinfo >> role=link[name="Privacy"]' },
      { expectUrl: '/dev/app/privacy' },
    ],
  },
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
