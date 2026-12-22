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
