#!/usr/bin/env node
/**
 * UI check: opens each route of scripts/ui-check.routes.mjs in headless Chrome
 * at phone and desktop size, in light and dark, and for each one
 *   - saves a full-page screenshot to ui-check-output/ (git-ignored),
 *   - FAILS if the page scrolls sideways (scrollWidth > clientWidth),
 *   - FAILS on console errors and uncaught exceptions,
 *   - FAILS if an interaction step fails,
 *   - REPORTS visible buttons / links smaller than 32px on the phone.
 *
 *   npm run ui:check                               everything
 *   npm run ui:check -- --only=overview,spending   some routes
 *   npm run ui:check -- --viewports=mobile --themes=dark
 *   npm run ui:check -- --widths=360,430           extra phone widths
 *   npm run ui:check -- --strict-targets           small targets fail the run
 *   npm run ui:check -- --base-url=http://localhost:3000
 *
 * It uses the Vite dev server at --base-url if one is already running,
 * otherwise it starts one and stops it at the end. The browser is the Chrome
 * already installed on the machine (CHROME_PATH, default /usr/bin/google-chrome);
 * nothing is downloaded. Requests to other hosts are answered empty, so the
 * check never touches the network.
 */
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { ROUTES, IGNORED_CONSOLE } from './ui-check.routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIN_TARGET = 32;
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// ---------------------------------------------------------------- arguments
const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, '').split('=');
    return [key, rest.length ? rest.join('=') : true];
  }),
);
const list = (value) => (typeof value === 'string' ? value.split(',').map((s) => s.trim()).filter(Boolean) : null);

const baseUrl = String(args['base-url'] ?? process.env.UI_CHECK_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const outDir = path.resolve(ROOT, String(args.out ?? 'ui-check-output'));
const only = list(args.only);
const themes = list(args.themes) ?? ['light', 'dark'];
const wantedViewports = list(args.viewports) ?? ['mobile', 'desktop'];
const extraWidths = (list(args.widths) ?? []).map(Number).filter((n) => n > 0);
const strictTargets = Boolean(args['strict-targets']);
const chromePath = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844, mobile: true },
  { name: 'desktop', width: 1280, height: 800, mobile: false },
]
  .filter((viewport) => wantedViewports.includes(viewport.name))
  .concat(extraWidths.map((width) => ({ name: `mobile-${width}`, width, height: 844, mobile: true })));

// ------------------------------------------------------------------ server
async function reachable(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return res.status < 500;
  } catch {
    return false;
  }
}

async function ensureServer() {
  if (await reachable(baseUrl)) return null;
  const { port } = new URL(baseUrl);
  console.log(`No dev server at ${baseUrl}; starting Vite...`);
  const child = spawn(
    process.execPath,
    [path.join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', port || '3000', '--strictPort'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none' } },
  );
  let log = '';
  child.stdout.on('data', (chunk) => (log += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Vite exited early:\n${log}`);
    if (await reachable(baseUrl)) return child;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  child.kill();
  throw new Error(`Vite did not answer at ${baseUrl} within 60s:\n${log}`);
}

// ------------------------------------------------------------- page checks
/** Runs in the page. Returns the sideways overflow and the elements that cause it. */
function measureOverflow() {
  const doc = document.documentElement;
  const clientWidth = doc.clientWidth;
  const scrollWidth = Math.max(doc.scrollWidth, document.body ? document.body.scrollWidth : 0);
  const offenders = [];
  if (scrollWidth > clientWidth) {
    for (const el of document.querySelectorAll('body *')) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.right > clientWidth + 0.5 || rect.left < -0.5) {
        const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 4).join('.') : '';
        offenders.push(
          `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''}> ` +
            `left ${Math.round(rect.left)} right ${Math.round(rect.right)} "${(el.textContent ?? '').trim().slice(0, 30)}"`,
        );
      }
    }
  }
  // The innermost elements are the useful ones; report the last few.
  return { clientWidth, scrollWidth, offenders: offenders.slice(-6) };
}

/** Runs in the page. Visible buttons / links smaller than `min` px on either side. */
function findSmallTargets(min) {
  const selector =
    'a[href], button, [role="button"], [role="tab"], [role="radio"], [role="menuitem"], [role="switch"], summary, select, input[type="checkbox"], input[type="radio"]';
  const found = [];
  for (const el of document.querySelectorAll(selector)) {
    if (el.closest('[data-chart-mark]') || el.closest('[data-ui-check-ignore]')) continue;
    if (el.disabled || el.getAttribute('aria-hidden') === 'true') continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (rect.width >= min && rect.height >= min) continue;
    // A checkbox / radio inside a label is as big as its label.
    const label = el.closest('label');
    if (label) {
      const labelRect = label.getBoundingClientRect();
      if (labelRect.width >= min && labelRect.height >= min) continue;
    }
    const name = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ');
    found.push({
      tag: el.tagName.toLowerCase(),
      name: name.slice(0, 40),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      inlineLink: el.tagName === 'A' && style.display === 'inline',
    });
  }
  return found;
}

function makeExpect(page) {
  const fail = (message) => {
    throw new Error(message);
  };
  return {
    async text(text, timeout = 5000) {
      await page.getByText(text).first().waitFor({ state: 'visible', timeout }).catch(() => fail(`expected text "${text}"`));
    },
    async noText(text) {
      if ((await page.getByText(text).count()) > 0 && (await page.getByText(text).first().isVisible())) {
        fail(`expected no text "${text}"`);
      }
    },
    async visible(selector, timeout = 5000) {
      await page.locator(selector).first().waitFor({ state: 'visible', timeout }).catch(() => fail(`expected visible: ${selector}`));
    },
    async hidden(selector, timeout = 5000) {
      await page.locator(selector).first().waitFor({ state: 'hidden', timeout }).catch(() => fail(`expected hidden: ${selector}`));
    },
    async url(pattern, timeout = 5000) {
      const matcher = pattern instanceof RegExp ? pattern : (url) => url.href.includes(pattern);
      await page.waitForURL(matcher, { timeout }).catch(() => fail(`expected URL ${pattern}, got ${page.url()}`));
    },
  };
}

/** Run one declarative step (see scripts/ui-check.routes.mjs for the vocabulary). */
async function runStep(step, ctx) {
  const { page, viewport, shot } = ctx;
  if (typeof step === 'function') return step(ctx);
  if (step.only && step.only !== (viewport.mobile ? 'mobile' : 'desktop')) return undefined;
  const expect = ctx.expect;
  if (step.click) return page.locator(step.click).first().click({ timeout: 5000 });
  if (step.tap) {
    const target = page.locator(step.tap).first();
    return viewport.mobile ? target.tap({ timeout: 5000 }) : target.click({ timeout: 5000 });
  }
  if (step.hover) return page.locator(step.hover).first().hover({ timeout: 5000 });
  if (step.fill) return page.locator(step.fill[0]).first().fill(step.fill[1], { timeout: 5000 });
  if (step.press) return page.keyboard.press(step.press);
  if (step.scroll === 'bottom') return page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  if (step.scroll === 'top') return page.evaluate(() => window.scrollTo(0, 0));
  if (step.scroll) return page.locator(step.scroll).first().scrollIntoViewIfNeeded({ timeout: 5000 });
  if (step.expectText) return expect.text(step.expectText);
  if (step.expectNoText) return expect.noText(step.expectNoText);
  if (step.expectVisible) return expect.visible(step.expectVisible);
  if (step.expectHidden) return expect.hidden(step.expectHidden);
  if (step.expectUrl) return expect.url(step.expectUrl);
  if (step.wait) return page.waitForTimeout(step.wait);
  if (step.screenshot) return shot(step.screenshot);
  throw new Error(`Unknown step: ${JSON.stringify(step)}`);
}

const describeStep = (step) => (typeof step === 'function' ? step.name || 'function step' : JSON.stringify(step));

async function settle(page, route) {
  await page.waitForSelector('#root > *', { timeout: 15_000 });
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  if (route.waitFor) await page.locator(route.waitFor).first().waitFor({ state: 'visible', timeout: 10_000 });
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  // Fixture responses and enter animations.
  await page.waitForTimeout(route.settleMs ?? 700);
}

async function checkRoute(browser, route, viewport, theme) {
  const id = `${route.name}-${viewport.name}-${theme}`;
  const result = { id, route: route.name, viewport: viewport.name, theme, failures: [], smallTargets: [], screenshots: [] };
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    isMobile: viewport.mobile,
    hasTouch: viewport.mobile,
    userAgent: viewport.mobile ? MOBILE_UA : undefined,
    colorScheme: theme,
    reducedMotion: 'reduce',
    locale: 'en-CA',
    timezoneId: 'America/Toronto',
  });
  await context.addInitScript((value) => {
    try {
      window.localStorage.setItem('cp-theme', value);
    } catch {
      /* storage blocked */
    }
  }, theme);
  // Stay offline: anything that is not the dev server gets an empty answer.
  const origin = new URL(baseUrl).origin;
  await context.route(
    (url) => url.origin !== origin && url.protocol.startsWith('http'),
    (request) => {
      const type = request.request().resourceType();
      if (type === 'stylesheet') return request.fulfill({ status: 200, contentType: 'text/css', body: '' });
      if (type === 'script') return request.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
      return request.fulfill({ status: 204, body: '' });
    },
  );

  const page = await context.newPage();
  const ignored = [...IGNORED_CONSOLE, ...(route.ignoreConsole ?? [])];
  const report = (kind, text) => {
    if (ignored.some((pattern) => pattern.test(text))) return;
    result.failures.push(`${kind}: ${text.slice(0, 300)}`);
  };
  page.on('console', (message) => {
    if (message.type() === 'error') report('console error', message.text());
  });
  page.on('pageerror', (error) => report('uncaught exception', String(error?.stack ?? error).split('\n').slice(0, 3).join(' | ')));

  const shot = async (suffix) => {
    const file = path.join(outDir, `${id}${suffix ? `-${suffix}` : ''}.png`);
    await page.screenshot({ path: file, fullPage: true, animations: 'disabled' });
    result.screenshots.push(path.relative(ROOT, file));
  };
  const checkOverflow = async (when) => {
    const overflow = await page.evaluate(measureOverflow);
    if (overflow.scrollWidth > overflow.clientWidth) {
      result.failures.push(
        `horizontal scroll ${when}: scrollWidth ${overflow.scrollWidth} > clientWidth ${overflow.clientWidth}` +
          (overflow.offenders.length ? `\n      ${overflow.offenders.join('\n      ')}` : ''),
      );
    }
  };

  try {
    await page.goto(`${baseUrl}${route.path}`, { waitUntil: 'load', timeout: 30_000 });
    await settle(page, route);
    await checkOverflow('on load');
    if (viewport.mobile) result.smallTargets = await page.evaluate(findSmallTargets, MIN_TARGET);
    await shot('');

    const steps = route.steps ?? [];
    const ctx = { page, viewport, theme, shot, expect: makeExpect(page), baseUrl };
    for (const [index, step] of steps.entries()) {
      try {
        await runStep(step, ctx);
      } catch (error) {
        result.failures.push(`step ${index + 1} ${describeStep(step)}: ${String(error?.message ?? error).split('\n')[0]}`);
        await shot(`step${index + 1}-failed`).catch(() => {});
        break;
      }
    }
    if (steps.length > 0) {
      await page.waitForTimeout(300);
      await checkOverflow('after steps');
      await shot('after');
    }
  } catch (error) {
    result.failures.push(`could not check the page: ${String(error?.message ?? error).split('\n')[0]}`);
    await shot('error').catch(() => {});
  } finally {
    await context.close();
  }
  if (strictTargets && result.smallTargets.length > 0) {
    result.failures.push(`${result.smallTargets.length} touch target(s) under ${MIN_TARGET}px`);
  }
  return result;
}

// -------------------------------------------------------------------- main
async function main() {
  const routes = ROUTES.filter((route) => !only || only.includes(route.name));
  if (routes.length === 0) {
    console.error(`No routes match --only=${only}. Known: ${ROUTES.map((r) => r.name).join(', ')}`);
    return 1;
  }
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const server = await ensureServer();
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const results = [];
  try {
    for (const route of routes) {
      for (const viewport of VIEWPORTS) {
        if (route.viewports && !route.viewports.includes(viewport.mobile ? 'mobile' : 'desktop')) continue;
        for (const theme of themes) {
          const result = await checkRoute(browser, route, viewport, theme);
          results.push(result);
          const mark = result.failures.length ? 'FAIL' : 'ok  ';
          const small = result.smallTargets.length ? `  (${result.smallTargets.length} small targets)` : '';
          console.log(`${mark} ${result.id}${small}`);
          for (const failure of result.failures) console.log(`       - ${failure}`);
        }
      }
    }
  } finally {
    await browser.close();
    server?.kill();
  }

  // Small targets, once per route (the same ones repeat across themes and widths).
  const smallByRoute = new Map();
  for (const result of results) {
    for (const target of result.smallTargets) {
      const key = `${result.route}|${target.tag}|${target.name}|${target.width}x${target.height}`;
      if (!smallByRoute.has(key)) smallByRoute.set(key, { route: result.route, ...target });
    }
  }
  if (smallByRoute.size > 0) {
    console.log(`\nTouch targets under ${MIN_TARGET}px on mobile (${strictTargets ? 'failing' : 'report only'}):`);
    for (const target of smallByRoute.values()) {
      console.log(
        `  ${target.route.padEnd(12)} <${target.tag}> "${target.name}" ${target.width}x${target.height}` +
          (target.inlineLink ? '  (inline text link)' : ''),
      );
    }
  }

  await writeFile(path.join(outDir, 'report.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((result) => result.failures.length > 0);
  console.log(
    `\n${results.length - failed.length}/${results.length} checks passed. Screenshots and report.json: ${path.relative(ROOT, outDir)}/`,
  );
  return failed.length > 0 ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
