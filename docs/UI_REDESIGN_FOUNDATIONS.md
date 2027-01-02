# UI redesign foundations

Shared pieces for the redesign: data colours, components, charts, the no-sign-in preview and the UI check. Visual rules live in [`design_system.md`](../design_system.md) (see "Data colours"); this page is the how-to.

Ground rules that every page keeps:

- Quiet surfaces, hairlines, no shadows, weights 400 / 500, one accent for actions and chrome.
- Gain / loss colours only for gain / loss. Status is a 6px dot plus a label.
- Radius: cards 12 (`rounded-cp-md`), buttons 10 (`rounded-cp`), tags 6 (`rounded-md`).
- Every money amount goes through a shared masking formatter (`formatCurrency`, `formatChartMoney`, `formatMoney`), including chart axes, tooltips and sentences, so "hide amounts" works.
- Nothing is tied to a fixed list of holdings, banks, sectors or merchants. Unknown names fall back to a neutral icon and colour.

## Quick start

```bash
npm run dev          # then open http://localhost:3000/dev/app
npm run ui:check     # screenshots + layout checks, phone and desktop, light and dark
```

No Clerk keys and no backend are needed for either.

## Data colours

Eight categorical colours (`--cp-data-1..8`) plus a neutral `--cp-data-other`, for charts, legends and category / sector markers only. Tailwind: `bg-cp-data-1` ... `bg-cp-data-8`, `bg-cp-data-other`.

```ts
import { createDataColorScale, dataColorVar, foldSeries } from '@/design/dataColors';

// Build ONCE from the full, unfiltered list, in a deterministic order (e.g. largest first).
const scale = useMemo(() => createDataColorScale(allSectors.map((s) => s.name)), [allSectors]);

scale.slot('Technology');   // 1..8, or 'other' for the 9th onwards and for unknown names
scale.color('Technology');  // 'var(--cp-data-1)'
scale.tint('Technology');   // soft fill for a well
dataColorVar(3);            // 'var(--cp-data-3)'

const { items, other } = foldSeries(series); // first 8 keep a colour, the rest become "Other"
```

- Keys match without regard to case or spacing.
- Filtering or re-sorting the visible rows must keep using the same `scale`, so survivors are not repainted.
- Always print a label or a legend next to a coloured mark. Text itself stays `text-cp-text` / `text-cp-muted`.
- Canvas charts (lightweight-charts) cannot read CSS variables: use `getDataColors()` / `getDataColor(slot)` from `@/design/charts`.

## Components

| Component | Import | Key props |
|---|---|---|
| `Logo` | `@/design/Logo` | `src?`, `name`, `size?: 'xs' \| 'sm' \| 'md' \| 'lg'` (18 / 24 / 32 / 36px), `outlined?` |
| `SectorIcon`, `CategoryIcon` | `@/design/EntityIcon` | `name`, `slot?: DataSlot`, `size?: 'sm' \| 'md' \| 'lg' \| 'text'`; `CategoryIcon` also `icon?` |
| `Flag` | `@/design/Flag` | `tone?: 'neutral' \| 'gain' \| 'loss' \| 'accent'`, `dot?` |
| `Segmented` | `@/design/Segmented` | `options`, `value`, `onChange`, `ariaLabel`, `size?: 'sm' \| 'md'`, `fullWidth?` |
| `InsightCard` | `@/design/InsightCard` | `title`, `sentence`, `icon?`, `action?`, `askAi?`, `onDismiss?`, `onMute?` |
| `InsightList` | `@/design/InsightList` | `insights`, `max?`, `empty?` |
| `Treemap` | `@/design/charts` | `items`, `ariaLabel`, `height?`, `changeSteps?`, `onSelect?` |
| `BarChart` | `@/design/charts` | `data`, `formatValue`, `ariaLabel`, `seriesLabel?`, `compareLabel?`, `color?`, `height?` |

All of them are on show, with invented data, at `/dev/app/components`.

### Logo

```tsx
import { Logo } from '@/design/Logo';

<Logo src={holding.logoUrl} name={holding.companyName ?? holding.symbol} />
<Logo name={institution.name} size="sm" outlined />   {/* quiet variant for public pages */}
```
`src` may be an https URL or an inline image (`data:image/...`); anything else shows the initial.

The public "Connects to" row (`ConnectsToList` in `features/marketing/publicUi.tsx`) takes its logos from the unauthenticated `GET /public/institutions` (`services/publicInstitutions.ts`, kept in memory for the session) and falls back to the built-in names while loading, on any error and for an empty list.

### Scroll position on route changes

`ScrollManager` (`@/app/ScrollManager`) is rendered once inside each router (`App.tsx`, `DevApp.tsx`). A new page starts at the top (or at its `#section`), back / forward returns to where the page was left, and a query-only or hash-only change on the same page is left alone. Pages do not need their own scroll-to-top code.


Shows the image when the URL is https and loads, otherwise the first letter of `name` on a neutral tile. `SecurityAvatar` (`@/components/ui/SecurityAvatar`) is now a thin wrapper around it.

### SectorIcon / CategoryIcon

```tsx
import { SectorIcon, CategoryIcon } from '@/design/EntityIcon';

<span className="flex items-center gap-2">
  <SectorIcon name={sector.name} slot={scale.slot(sector.name)} />
  {sector.name}
</span>
<CategoryIcon name={categoryLabel(row.category)} icon={categoryIcon(row.category)} slot={scale.slot(row.category)} size="lg" />
```

`SectorIcon` picks its icon by keyword on the name (`src/design/entityIcons.ts`); anything else gets the neutral icon. Built-in spending categories have one fixed icon each, `CATEGORY_META[key].icon`, and no two share one: pass it as `icon` (`visuals.icon(key)` on the Spending page). Without `icon`, which is the case for a category the user added, the words of its name decide, and a name no rule knows shows its first letter. For a transaction use `TransactionIcon`, which also covers the ones without a category (income, transfer, investment, not sure). To cover a new word, add a rule; to add an icon, add it to `ICON_MAP` in `src/design/Icons.tsx` (Line Awesome only). The marker is decorative, so the name must be printed beside it.

### Flag

```tsx
import { Flag } from '@/design/Flag';

<Flag tone="accent">Price went up</Flag>
<Flag tone="gain">Synced</Flag>
<Flag dot={false}>Optional</Flag>
```

### Segmented

```tsx
import { Segmented } from '@/design/Segmented';

<Segmented
  ariaLabel="Range"
  options={[{ value: '1M', label: '1M' }, { value: '1Y', label: '1Y' }]}
  value={range}
  onChange={setRange}
/>
```

A radio group: Tab lands on the selected segment, arrow keys / Home / End move and select. It never widens the page; on a narrow screen the segments scroll inside the control. `fullWidth` shares the width equally.

### InsightCard / InsightList

```tsx
import { InsightList } from '@/design/InsightList';
import type { Insight } from '@/design/insights';

const insights: Insight[] = [
  {
    id: 'concentration-2026-12',          // stable id: what "Dismiss" remembers
    kind: 'concentration',                // rule kind: what "Don't show this kind again" remembers
    title: 'Top 5 holdings are 41% of the total',
    sentence: <>The largest one alone is worth {formatCurrency(value, currency)}.</>,
    icon: 'chart',
    action: { label: 'See concentration', to: '/portfolio' },
    askAi: 'Are my top 5 holdings too large a share of my portfolio?',
  },
];

<InsightList insights={insights} max={3} />
```

`InsightList` hides dismissed ids and muted kinds and saves both through `useInsightPreferences()` (`@/hooks/useInsightPreferences`): optimistic, rolled back if the save fails. The client is `src/services/insightPreferences.ts`:

- `GET /insights/preferences` returns `{ dismissed: string[], muted: string[] }`
- `POST /insights/preferences` with `{ action: 'dismiss' | 'mute' | 'unmute' | 'restore', key }` returns the same shape
- If the endpoint answers 404 or cannot be reached, the same operations run against `localStorage` (`cp-insight-preferences`), so the cards still work.

Use `InsightCard` directly for a one-off card, and `InsightListView` when you want to supply the dismissed / muted lists yourself. Build the `sentence` with the masking formatters; the page re-renders on "hide amounts" because every app page sits inside `AmountsAware`.

Layout: the icon, the title and the controls share the first row; the sentence and the links run the full width of the card underneath. Do not wrap the card in something that narrows the sentence.

### ActionMenu

`@/design/ActionMenu`: an icon-only button (accessible name and tooltip from `label`) that opens a small menu of actions. Use it to keep a page header to one row: one primary button with words, everything else an icon button or a menu. Arrow keys, Home / End, Escape and Tab work; rows are 40px on touch screens; the menu never grows wider than the screen. `ICON_BUTTON_CLASS` is the matching style for a plain icon button (give it `aria-label` and `title`).

### Labels from the API (`humanizeLabel`)

Never print a raw key. `humanizeLabel` in `@/utils/labels` turns any machine key or lower-case name into a display label by rule (`mutual_fund` -> "Mutual Fund", `cdsl` -> "CDSL", `etf` -> "ETF", "mutual Funds" -> "Mutual Funds"), with no list of the values seen: words the source wrote with capitals are kept, a short word without a vowel is a code, plus a small documented set of generic finance acronyms. `describeAccountType` adds the two account types that need words: a missing type is "Other accounts" (with a note), `manual` is "Added by hand".

### Portfolio numbers shared by pages

`@/lib/portfolio/portfolioStats` is the one place that works out the numbers more than one page prints: the largest security and "top 5" share, how many holdings are above / below cost, and how many are down more than 10%. Overview and Holdings both call it (map your rows to `Lot`s). Its header comment fixes the definitions: a holding is one security in one account, a security is the same symbol and currency added up, shares are of investments (no cash), and a holding with unknown cost (`costKnown: false`) has no gain. `pagesAgree.test.ts` checks the two pages against each other.

### "Ask AI" prefill

```ts
import { chatPrefillHref } from '@/utils/chatPrefill';

<Link to={chatPrefillHref('Why did my spending go up this month?')}>Ask AI</Link>
```

Opens `/chat?q=...`. The chat page puts the question in the composer (it is not sent) and removes `q` from the URL. `InsightCard`'s `askAi` prop does this for you.

### Treemap

```tsx
import { Treemap, type TreemapItem } from '@/design/charts';

const tiles: TreemapItem[] = holdings.map((h) => ({
  id: h.symbol,
  value: valueInBaseCurrency(h),                 // sets the area; never printed
  label: h.symbol,
  sublabel: formatCurrency(h.currentValue, h.currency),   // already formatted (masked)
  tone: { kind: 'change', percent: dayChangePercent(h) }, // or { kind: 'data', slot: scale.slot(sector) }
  logoUrl: h.logoUrl,
  tooltip: h.companyName,
}));

<Treemap ariaLabel="Holdings by value" items={tiles} height={320} />
```

Tiles are buttons: focusable, and hover / focus / tap opens the tooltip. Labels, sublabels and logos drop out when a tile is too small (the tooltip still has them). The layout is the pure function `squarify(items, width, height, getValue)` in `src/design/charts/treemapLayout.ts`. The Treemap prints only the strings you pass, so format money before handing it over.

### BarChart

```tsx
import { BarChart, formatChartMoney } from '@/design/charts';

<BarChart
  ariaLabel="Spending by month"
  data={months.map((m) => ({ key: m.id, label: m.short, title: m.long, value: m.total, compare: m.lastYear }))}
  formatValue={(v) => formatChartMoney(v, currency)}   // masks the axis and the tooltip
  seriesLabel="This year"
  compareLabel="Last year"
/>
```

For daily or monthly amounts (values below zero draw as zero). The net worth trend stays on TradingView Lightweight Charts through `TimeSeriesChart`.

### `TimeBarChart`: amounts over time with a crosshair and a read-out

For a time axis where people want to read single days (Spending "Day by day" and its running total). It is TradingView Lightweight Charts, like `TimeSeriesChart`: histogram bars (`variant="histogram"`, the default) or a filled line (`variant="area"`), the previous period as a muted line, a crosshair that follows the pointer, and a read-out row above the plot with the date, both amounts, the difference and a note. `BarChart` stays for small category-style bar charts (the public pages use it).

```tsx
import { TimeBarChart } from '@/design/charts';

<TimeBarChart
  ariaLabel="Spending by day"
  data={days.map((d) => ({ time: d.date, title: d.longDate, value: d.total, compare: d.previous, note: `${d.count} purchases` }))}
  formatValue={(v) => formatMoney(v, currency)}                       // read-out and table; masked by "hide amounts"
  formatAxisValue={(v) => formatMoney(v, currency, { whole: true })}  // optional shorter axis labels
  slot={1}                       // data colour of the main series (resolved for the canvas, follows the theme)
  seriesLabel="December"
  compareLabel="November"
  summary={{ title: 'Dec 1 – Dec 22, 2026', value: total, compare: previousTotal, note: '64 purchases' }}  // shown while nothing is pointed at
  describeDifference={(value, compare) => ({ text: '$12.40 more', tone: 'loss' })}  // optional wording of the difference
/>
```

- Mouse: move over the plot. Touch: tap, or drag sideways (vertical swipes still scroll the page). Keyboard: the chart is focusable; Left / Right / Home / End walk the marks, Escape clears. Each keyboard step is announced, and the same numbers are in a visually hidden table.
- `time` is a calendar day (`YYYY-MM-DD`), ascending and unique; for week or month buckets pass the bucket's first day and set `customTicks` to print each datum's `label` on the axis.
- The library draws without animation, so there is nothing extra to do for `prefers-reduced-motion`. Its attribution logo stays on, as on the net worth trend.
- Tests: jsdom has no canvas. Mock the library with the shared stand-in and drive it from `chartMock` (`moveCrosshair('2026-12-10')`, `series`, `charts`):

```ts
vi.mock('lightweight-charts', async () => (await import('@/test/lightweightChartsMock')).lightweightChartsModule());
```

## Mobile

- `AppLayout`: below `md` the header keeps brand, hide-amounts, theme and account (40px targets) and the pages are in the fixed bottom bar (52px targets). Add `shortLabel` to a nav item whose label is too long for a 360px screen.
- `PageShell`: 16px side padding below `sm`, 24px from `sm` up.
- Grid and flex children that hold long text or tables need `min-w-0`; wide tables go in an `overflow-x-auto` wrapper (make it `relative` if anything inside is `sr-only`).

## Preview without sign-in

`/dev/app/...` renders the real page components inside the real `AppLayout`, signed in as the invented user "Alex Morgan", with every API call answered from fixtures. It exists only in `npm run dev`; production builds drop it.

| URL | Shows |
|---|---|
| `/dev/app` | index of all previews |
| `/dev/app/overview`, `/portfolio`, `/spending`, `/connections`, `/chat`, `/settings` | the app pages (the same list as the real routes, `src/app/appPages.tsx`) |
| `/dev/app/home`, `/privacy`, `/login`, `/signup` | public pages, signed out (the Clerk form is a placeholder box) |
| `/dev/app/components` | the shared components |

Add `?scenario=empty` to see empty states (`/dev/app/overview?scenario=empty`). Links inside the app stay inside the preview.

The real public routes (`/`, `/privacy`, `/login`, `/signup`) need `REACT_APP_CLERK_PUBLISHABLE_KEY`; without it the app stops at start-up, which is why they have previews here.

`?scenario=many` (Overview and Holdings) is a generated portfolio of about 190 invented holdings with a long tail, the same security in several accounts, raw keys in place of labels, missing account types and unknown cost (`src/dev/fixtures/manyHoldings.ts`). Use it for anything that lists or counts holdings.

### Adding fixtures

Everything is in `src/dev/fixtures/`. One list, `src/dev/fixtures/index.ts`, registers a response per endpoint:

```ts
export const FIXTURES: readonly FixtureRoute[] = [
  get('/portfolio', portfolioFixture),
  get('/insights/list', INSIGHTS),                          // fixed JSON
  get('/holdings/:symbol', ({ params }) => bySymbol(params.symbol)),
  post('/thing', ({ body, scenario }) => ...),              // from the request
  post('/thing/fail', () => json({ message: 'No' }, 409)),  // another status
];
```

1. Put the sample data in a file in that folder (`portfolio.ts`, `spending.ts`, `connections.ts`, ...), typed with the feature's contract types.
2. Add one line to `FIXTURES`. The first match wins; `:name` matches one path segment and `*` the rest.
3. A handler gets `{ method, url, path, params, body, scenario }` and returns plain data (sent as 200 JSON) or a `Response`.

A call with no fixture answers 404 and logs `[fixtures] no fixture for METHOD /path` in the browser console. Sample data must be invented: no real people, accounts, merchants or amounts. Use the helpers in `dates.ts` so dates stay recent.

## UI check

```bash
npm run ui:check                                  # all routes, phone 390x844 + desktop 1280x800, light + dark
npm run ui:check -- --only=overview,spending      # some routes
npm run ui:check -- --viewports=mobile --themes=light
npm run ui:check -- --widths=360,430              # extra phone widths
npm run ui:check -- --strict-targets              # small touch targets fail the run
```

It uses the dev server on `http://localhost:3000` if one is running, otherwise it starts Vite and stops it afterwards. The browser is the installed Chrome (`CHROME_PATH`, default `/usr/bin/google-chrome`); nothing is downloaded and other hosts are answered empty.

For each route, viewport and theme it:

- saves a full-page screenshot to `ui-check-output/` (git-ignored), plus `report.json`
- fails if the page scrolls sideways, and names the elements sticking out
- fails on console errors and uncaught exceptions
- fails if an interaction step fails
- lists visible buttons and links under 32px on the phone (report only, unless `--strict-targets`). Chart marks carry `data-chart-mark` and are skipped; add `data-ui-check-ignore` to skip something else on purpose.

Look at the phone screenshots yourself before calling a page done.

### Adding routes and interaction steps

Edit `scripts/ui-check.routes.mjs`:

```js
{
  name: 'spending',
  path: '/dev/app/spending',
  steps: [
    { tap: 'role=radio[name="Month"]' },            // tap on the phone, click on desktop
    { expectText: 'Spending by month' },
    { scroll: 'text=Recent transactions' },
    { click: 'role=button[name="Dismiss"] >> nth=0' },
    { expectHidden: 'text=Top 5 holdings' },
    { screenshot: 'after-dismiss' },
    async ({ page, viewport, expect }) => { /* anything else, with the Playwright page */ },
  ],
},
```

Steps: `click`, `tap`, `hover`, `fill: [selector, value]`, `press`, `scroll: 'top' | 'bottom' | selector`, `expectText`, `expectNoText`, `expectVisible`, `expectHidden`, `expectUrl`, `wait`, `screenshot`, or a function. Add `only: 'mobile'` or `only: 'desktop'` to a step that applies to one size. Selectors are Playwright selectors (`role=...`, `text=...`, CSS). The sideways-scroll check runs again after the steps and a second screenshot (`-after`) is saved.
