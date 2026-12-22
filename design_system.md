# CapitalPulse Design System

**Source of truth:** the Landing page (`src/features/marketing/LandingPage.tsx`) and this document.  
**Direction:** Mercury / Ramp / Linear restraint — quiet surfaces, one accent, monochrome elsewhere. Dark and light share the same structure; light is not a different aesthetic.

Use this guide when updating existing pages or building new ones so the whole product feels like one system.

**Also see:** [`docs/DESIGN_SYSTEM_GUIDE.md`](docs/DESIGN_SYSTEM_GUIDE.md) for UI primitive import paths (`src/components/ui/*`). Token/visual rules live **here**; that file is a thin companion, not a second palette.

---

## 1. Color tokens

| Role | CSS variable | Dark | Light | Use for |
|---|---|---|---|---|
| Canvas | `--cp-canvas` | `#0f1115` | `#f7f8fa` | Page background |
| Card / surface | `--cp-card` | `#181b21` | `#ffffff` | Panels, cards, modals |
| Border / hairline | `--cp-border` | `#2a2e37` | `#e2e4e9` | Dividers, card edges, inputs |
| Text primary | `--cp-text` | `#edeef0` | `#14161a` | Headings, primary values |
| Text secondary | `--cp-text-muted` | `#9a9fa8` | `#5c6270` | Labels, helper copy, meta |
| Accent | `--cp-accent` | `#2563eb` | `#2563eb` | Primary CTA, brand mark, key links |
| Gain | `--cp-gain` | `#10b981` | `#059669` | Positive P&L, synced status |
| Loss | `--cp-loss` | `#ef4444` | `#dc2626` | Negative P&L only |

### Color rules
1. **One primary accent action per screen.** Accent blue is for the main CTA (and the logo square). Do not scatter blue across icons, charts, and badges.
2. **Gain / loss are the only other saturated colors in chrome.** Everything else stays in the canvas → card → border → text stack. The one exception is data: see **Data colours** below.
3. **Currency badges (USD / CAD / INR)** use muted chips: canvas fill + border + secondary text. Never flag colors or full-saturation fills.
4. **No purple, teal gradients, glow, or multi-color icon grids** (category and sector markers use the data colours; feature icons do not). The old Tailwind `primary-*` / `accent-*` (cyan) scales are legacy — prefer these tokens when restyling a page.
5. Theme transitions: `background` and `color` ease over ~300ms when toggling light/dark.

### Data colours

A fixed set of eight categorical colours exists for **data only**: chart series, legends, and category or sector markers (the tinted icon well beside a category or sector name). Buttons, links, nav and every other piece of chrome stay one-accent.

| Slot | CSS variable | Light | Dark |
|---|---|---|---|
| 1 | `--cp-data-1` | `#257de0` | `#338ced` |
| 2 | `--cp-data-2` | `#f47230` | `#e76624` |
| 3 | `--cp-data-3` | `#00b894` | `#00a888` |
| 4 | `--cp-data-4` | `#f2a600` | `#d28e05` |
| 5 | `--cp-data-5` | `#ee7fac` | `#e24d8b` |
| 6 | `--cp-data-6` | `#008a17` | `#0aac23` |
| 7 | `--cp-data-7` | `#6a4ce2` | `#9887ef` |
| 8 | `--cp-data-8` | `#ec4647` | `#eb6263` |
| Other | `--cp-data-other` | `#aab0bb` | `#6b7280` |

Tailwind: `bg-cp-data-1` … `bg-cp-data-8`, `bg-cp-data-other` (also `text-` / `border-` / `fill-` / `stroke-`). Code: `createDataColorScale` in `src/design/dataColors.ts`; canvas charts read resolved values with `getDataColors()` from `src/design/charts`.

#### Data colour rules
1. **Fixed order, by entity, never cycled.** The first entity gets slot 1, the second slot 2, and so on. Do not start again at slot 1 after slot 8.
2. **A 9th series folds into "Other"**, drawn in the neutral grey `--cp-data-other`. Anything unknown is also "Other".
3. **Colour follows the entity, not its rank.** Build the scale once from the full, unfiltered list and keep it; filtering or re-sorting must not repaint the survivors.
4. **Never colour alone.** Every coloured mark has a text label or a legend entry next to it.
5. **Text never wears a series colour.** Labels, values and legend text stay `--cp-text` / `--cp-text-muted`; only the mark (bar, slice, line, dot, well, well icon) is coloured.
6. **Data only.** No data colour on buttons, links, nav, toggles, status dots or decorative icons. Gain / loss keep their own tokens and their own meaning.

### Suggested CSS variables (app shell)

```css
:root {
  --cp-canvas: #f7f8fa;
  --cp-card: #ffffff;
  --cp-border: #e2e4e9;
  --cp-text: #14161a;
  --cp-text-muted: #5c6270;
  --cp-accent: #2563eb;
  --cp-gain: #059669;
  --cp-loss: #dc2626;
  --cp-radius-sm: 6px;
  --cp-radius: 10px;
  --cp-radius-md: 12px;
  --cp-radius-lg: 16px;
  --cp-max: 1180px;
}

[data-theme="dark"] {
  --cp-canvas: #0f1115;
  --cp-card: #181b21;
  --cp-border: #2a2e37;
  --cp-text: #edeef0;
  --cp-text-muted: #9a9fa8;
  --cp-gain: #10b981;
  --cp-loss: #ef4444;
}
```

---

## 2. Typography

| Role | Size | Weight | Tracking | Notes |
|---|---|---|---|---|
| Display / hero | `clamp(32px, 5vw, 46px)` | 500 | `-0.02em` | Landing heroes only |
| Page title | `30–32px` | 500 | `-0.01em` | Section / page H1–H2 |
| Section title | `26px` | 500 | `-0.01em` | Narrow editorial blocks |
| Card title | `16–20px` | 500 | `-0.01em` | Feature / panel headers |
| Body | `15–17px` | 400 | normal | Line-height `1.6–1.65` |
| Secondary body | `14px` | 400 | normal | Descriptions, FAQ answers |
| Label / meta | `12–13px` | 500 | `0.06em` uppercase for eyebrows | Muted color |
| Step index | `12px` | 500 | `0.08em` | Accent color |
| Financial hero | `40–56px` | 500 | `-0.02em` | Net worth, big KPIs |
| Financial row | `13–15px` | 500 | normal | Amounts in lists/tables |

### Type rules
- **Font:** Inter (weights 400 and 500 are enough; avoid 700/800 for UI chrome).
- **Numbers:** always `font-variant-numeric: tabular-nums` for money, %, and table columns.
- Prefer **weight 500 over bold** for titles — matches the landing’s editorial feel.
- Antialiased rendering on body (`-webkit-font-smoothing: antialiased`).
- Marketing copy: `text-wrap: pretty` on long headlines.

---

## 3. Layout & spacing

| Token | Value | Use |
|---|---|---|
| Content max width | `1180px` | App + marketing content shell |
| Narrow reading | `680–720px` | Problem statements, FAQ, security copy |
| CTA band | `880px` | Final CTA cards |
| Horizontal padding | `32px` (clamp smaller on mobile) | Page edges |
| Section vertical rhythm | `96px` bottom padding typical | Between major sections |
| Card padding | `24–32px` (marketing), `16–24px` (app) | Surfaces |
| Stack gaps | `10 / 12 / 16 / 20 / 24 / 32 / 56px` | Prefer these steps |

### Layout principles
1. **Lead with one number.** Dashboards and summaries open with a single hero metric (e.g. total net worth in base currency) before breakdowns or tables.
2. **One job per section.** One headline, one short supporting sentence, then content.
3. **Hairline structure over chrome.** Use 1px borders and surface steps for hierarchy — not shadows, colored backgrounds, or nested cards.
4. **Marketing pages:** brand mark + name visible; hero stays calm (no floating badges on media).
5. **App pages:** same tokens; denser padding OK; still one accent CTA per view.

---

## 4. Radius, borders, elevation

| Element | Radius | Border | Shadow |
|---|---|---|---|
| Icon wells / currency chips | `6–9px` | 1px `--cp-border` | none |
| Buttons, inputs | `10px` | primary: none; secondary: 1px | none |
| Cards / panels | `12px` | 1px `--cp-border` | none |
| Large CTA / modal shells | `16px` | 1px `--cp-border` | none |
| Pills (prompt chips) | `999px` | 1px `--cp-border` | none |
| Theme toggle track | `12px` | 1px | none |

Elevation comes from **canvas → card** surface step, not drop shadows. Avoid multi-layer shadows, glow, and “lift on hover” that reintroduces SaaS-template chrome.

---

## 5. Components

### Brand mark
- Square `32×32` (nav) or `22×22` (footer), radius `8` / `6`, fill `--cp-accent`.
- White pulse polyline icon (line chart mark), stroke ~2.2.
- Wordmark: “CapitalPulse”, 19px / weight 500 next to the mark.

### Buttons
| Variant | Style |
|---|---|
| Primary | Fill `--cp-accent`, white text, padding `13px 24px` (marketing) or compact app equivalent, radius 10, weight 500 |
| Secondary / ghost | Transparent, 1px `--cp-border`, `--cp-text`, same padding/radius |
| Header compact | Secondary with `9px 18px`, 14px type |

Do **not** use shine sweeps, scale-up hover, or gradient fills on buttons.

### Cards / panels
- Background `--cp-card`, border 1px `--cp-border`, radius 12, padding 24–32.
- Optional subtle accent wash: large soft circle at `opacity: 0.06` of accent (landing hero card only — sparingly).
- Interactive app cards: border color may deepen slightly on hover; no heavy shadow.

### Status
- Pattern: **6px colored dot + uppercase/small label** (e.g. green + `SYNCED`).
- Prefer this over pill badges with icons.

### Tags / chips
- Coming soon / roadmap tags: 11px, weight 500, accent text, 1px border, radius 6, padding `3–4px 8–9px`.
- Prompt / filter chips: pill radius, card fill, muted text, 13px.
- Broker initials: `24×24`, canvas fill, border, 10px muted letter.

### Currency / code badges
- `22–26px` square, radius 6–7, canvas + border, 9–10px weight 500 muted code (`USD`).
- Pair with muted label + primary weight-500 amount on the right.

### Lists & metric rows
- Dividers: 1px `--cp-border`.
- Label muted left, value primary (or gain if positive) right.
- Family / allocation bars: thin 8px track, segments in accent / gain / muted — no legends with rainbow colors.

### Icons & visual sizzle

Restraint is not “no icons.” Icons and soft color washes are how the UI stays alive — but every icon must **harmonize with the token palette**, never invent its own hue.

#### Icon anatomy (required)
| Part | Spec |
|---|---|
| Library | **Icons8 Line Awesome** via `react-icons/lia` — do not hand-draw feature icons or mix Lucide/FA fills on design-system pages. |
| Wrapper | `AppIcon` in `src/design/Icons.tsx` maps semantic names (`pulse`, `sync`, `chat`, …) → `Lia*` components. Add new icons there, not inline. |
| Glyph | Line Awesome solid/outline set. Size **16–20px** in UI; **18px** default inside wells. |
| Well | Square **32–40px** (36px default), radius **8–10px**. Always wrap feature icons in a well. |
| Stroke/color | Pass `color={palette.accent\|muted\|gain\|loss}` into `AppIcon` — never hard-code rainbow fills on the glyph. |
| Well fill | **Tinted accent**, not solid rainbow: `withAlpha(accent, 0.08–0.12)` fill + `withAlpha(accent, 0.18–0.25)` border. |
| Well (muted) | Canvas or transparent fill + `--cp-border`; muted icon color. |
| Well (success) | `withAlpha(gain, 0.10)` fill + `withAlpha(gain, 0.22)` border; gain icon color. |
| Brand mark | Accent square + white `LiaChartLineSolid` (`BrandMark`). |

```jsx
import { AppIcon } from '@/design/Icons';
import { IconWell } from '@/design/IconWell';

<IconWell palette={p} tone="accent">
  <AppIcon name="sync" color={p.accent} size={18} />
</IconWell>
```

Helper: `withAlpha(hex, alpha)` in `src/design/tokens.ts`.

#### Color harmony rules
1. **One family per screen.** Feature icons share **accent** tint wells. Do not assign blue / green / purple / orange wells per feature. Category and sector markers (`CategoryIcon`, `SectorIcon`) are data, not features: their well takes the entity's data colour.
2. **Brand mark** is the only solid accent square with a **white** glyph.
3. **Dots** in lists may be accent (emphasis) or muted/border (quiet). Never multi-color status dots unless gain/loss semantics.
4. **Checkmarks** in “coverage” lists: accent stroke (or gain if the row is a confirmed success state).
5. Icons never sit naked on the page for features — always a well so stroke + tint read as one unit.

#### Allowed sizzle (keep the polish)
| Effect | Spec | Where |
|---|---|---|
| Accent wash orb | Large circle, accent @ **0.05–0.08** opacity | Hero / product mock cards |
| Tinted icon wells | As above | Feature grids, auth highlight rows, waitlist benefits |
| Soft card hover | Border shifts toward accent @ ~0.35 opacity; optional `translateY(-1px)` — **no** drop-shadow stack | Interactive marketing cards |
| Enter motion | opacity + 16px rise, ~0.5–0.7s | Hero mock, first fold |
| Focus ring | Accent @ ~0.35, 2px | Inputs / buttons |
| Status pulse (rare) | Gain dot only for live `SYNCED` | Connection status |

#### Forbidden sizzle
- Per-icon rainbow fills (`bg-cyan-100` + `bg-rose-100` + …)
- Purple / teal / orange decorative icons
- Glow, neon, multi-layer shadows, shine sweeps on buttons
- Emoji as UI icons; gradient text on logos
- Hand-drawn SVG icon sets or mixing Lucide/FA with Line Awesome on design-system surfaces
- Continuous float / bounce loops on app chrome

#### Density guidance
- **Marketing:** icon wells on every feature card; soft wash on 1–2 product mocks; 2–3 motions max.
- **Auth / waitlist:** small wells beside highlight rows (not only dots); one brand mark; no rainbow grids.
- **App dashboards:** wells for empty states and section headers; muted icons in tables/toolbars.

Shared building blocks: `BrandMark`, `IconWell`, `AppIcon` (Line Awesome via `react-icons/lia`) in `src/design/`.

### Forms (app)
- Inputs: card surface or canvas, 1px border, radius 10, primary text.
- Focus: accent ring (subtle), not thick primary glow.
- Labels: 13px muted or 14px primary.

### FAQ / accordion
- Card shell, radius 12, hairline border.
- Question: 15px / 500; answer: 14px muted.
- Expand control: `+` rotating to `×` feel (45°) — keep minimal.

### Charts
- Gridlines: muted / border color, low contrast.
- User’s primary series: accent **or** gain — pick one intent.
- Gain/loss colors only for P&L semantics.
- Sparklines: 2–2.2 stroke, no fill gradient unless necessary.
- **Time series / net worth:** TradingView `lightweight-charts` via `src/design/charts/TimeSeriesChart.tsx` — theme from `--cp-*`.
- **Allocation:** custom SVG donut + legend list (`DonutChart`) — no slice labels.
- **Ranked values (winners, holdings):** `BarList` HTML bars — hairline track, single fill, no Recharts chrome.
- **Categorical series (sectors, categories, asset classes):** the eight data colours, assigned with `createDataColorScale` (see **Data colours**). `ALLOCATION_COLORS` (accent → blue steps → slate) is the older single-hue set and remains for charts not yet moved over.
- **Treemap / bars:** `Treemap` and `BarChart` in `src/design/charts` — SVG / HTML, `--cp-*` variables, amounts through the masking formatters.

---

## 6. Motion

| Motion | Spec | When |
|---|---|---|
| Theme swap | `background` / `color` 0.3s ease | Theme toggle |
| Enter | opacity 0→1, `translateY(16px→0)`, ~0.7s ease | Hero product cards |
| Toggle knob | `left` 0.25s ease | Theme switch |
| FAQ chevron | transform 0.2s | Accordion |

Use **2–3 intentional motions** per visually led page. Avoid continuous float/bounce/shimmer loops on interior app screens.

---

## 7. Page patterns

### Marketing / landing
1. Header: logo + optional theme toggle + one compact CTA  
2. Hero: eyebrow → headline → body → primary + secondary CTAs → trust line  
3. Product proof: one hero metric card, then feature / how-it-works  
4. Deeper story sections (family, AI) with mock UI on one side  
5. FAQ → final CTA card → quiet footer  

### App / dashboard
1. Canvas background for the shell  
2. Open with **one** net-worth (or equivalent) figure + muted period change in gain/loss  
3. Secondary cards for allocation, accounts, family — hairline only  
4. One accent primary action (Connect broker, Sync, Ask AI, etc.)  
5. Tables: tabular nums, muted headers, hairline rows  

### Auth / waitlist / settings
Same tokens. Prefer centered narrow column (`max-width` ~480–560), card surface for the form, one primary button.

---

## 8. Content & voice (UI)

- Plain, direct, trustworthy — avoid hype (“revolutionary”, emoji fire badges).
- Money always shows currency context (`C$`, `$`, `₹`) when relevant.
- Status language: `SYNCED`, `Live now`, `In progress`, `Coming soon` — short and factual.
- Empty states: one sentence + one action, same button styles.

---

## 9. Do / don’t

**Do**
- Match landing tokens exactly when restyling a page  
- Use hairlines and surface steps for hierarchy  
- Put tabular nums on every financial figure  
- Keep accent rare and intentional  
- Put feature icons in **accent-tinted wells** so color and glyph blend  
- Use soft wash / enter motion for sizzle without breaking restraint  

**Don’t**
- Reintroduce purple / cyan / multi-gradient heroes  
- Stack cards inside cards with shadows  
- Put floating promo badges on hero media  
- Use Inter Black / ultra-bold display for app chrome  
- Color every icon a different hue  
- Treat the old `primary-500` / `accent-500` Tailwind palette as the brand going forward  

---

## 10. Migration notes (existing app)

When updating a page:
1. Swap page background to `--cp-canvas` (or equivalent Tailwind mapping once tokens are wired).  
2. Replace white cards + heavy shadows with `--cp-card` + `--cp-border` radius 12.  
3. Retarget primary buttons to `#2563eb`; demote secondary to outline.  
4. Recolor gain/loss to the gain/loss tokens; remove decorative greens/teals.  
5. Soften typography to weight 500 titles; add `tabular-nums` to money columns.  
6. Remove float/shimmer/gradient-text utilities from that page’s UI.  
7. Ensure one clear primary CTA remains.

**Reference implementation:** `src/features/marketing/LandingPage.tsx` (+ `sections/*`) and token helpers in `src/design/tokens.ts`.

**UI primitives:** `src/components/ui/` (`Button`, `Card`, `Badge`, `Input`, `Modal`, `Alert`, …) — prefer `--cp-*` / `bg-cp-*` classes. See [`docs/DESIGN_SYSTEM_GUIDE.md`](docs/DESIGN_SYSTEM_GUIDE.md) for import paths.

---

## 11. Checklist (new or restyled page)

- [ ] Uses canvas / card / border / text / muted / accent / gain / loss only  
- [ ] One primary accent action  
- [ ] Inter 400/500; tabular nums on money  
- [ ] Radius 10 buttons, 12 cards; hairline borders; no heavy shadow  
- [ ] Feature icons use accent-tinted wells (same family, not rainbow)  
- [ ] Data colours appear only in charts, legends and category / sector markers, each with a label  
- [ ] At least one allowed sizzle touch on marketing/auth (wash, wells, or enter motion)  
- [ ] Hero metric first on summary views  
- [ ] Works in light and dark with the same structure  
- [ ] No purple/glow/gradient-text/emoji-badge chrome  
