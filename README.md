# CapitalPulse — Frontend

Web app and marketing site for [CapitalPulse](https://capitalpulse.app), a multi-currency (USD / CAD / INR) portfolio tracker with an AI assistant. One view of holdings across US, Canadian and Indian brokers, in the currency you choose.

The API and AI agent live in [`portfolio-ai-backend`](https://github.com/azilpelwar/portfolio-ai-backend). Coding agents (and humans who want the short version) should start with [`AGENTS.md`](AGENTS.md).

## What's in the app

- **Overview**: net worth with one-click display currency (USD / CAD / INR), a net-worth trend chart, allocation by currency, broker and account type, top gains and losses, and CSV/PDF export.
- **Holdings**: search, filter and manual add/edit. Each holding keeps its own currency.
- **Brokers**: read-only connections through Plaid (US/Canada, currently sandbox) and Zerodha Kite (India).
- **AI assistant**: streaming answers with a tool trace and interactive chart cards (currency and range switch without another model call).
  - Confirm cards: nothing is saved without the user's approval.
  - Conversation sidebar, follow-up suggestions, and saved memories.
- **Spending** (`/spending`): credit card spending by category and card (today, last 7 days, month to date vs last month, 30-day chart, recent purchases with re-categorise), from Plaid card transactions with alert emails as fallback. A read-only **kiosk** view (`/kiosk`) turns a wall tablet or a phone home screen into an always-on display. See [docs/SPENDING_DASHBOARD.md](docs/SPENDING_DASHBOARD.md).
- **Onboarding**: empty states that explain each page for new users.
- **Theme**: one dark/light toggle shared by the landing page and the dashboard.
- **Landing page**: a 90-second narrated product tour recorded from the live app (`public/media/`), sign in / sign up, and a roadmap that only claims what is live.
- **Not finished**: Family view (UI only, hidden in the app), bank transactions (Gmail connect paused on the backend), and Settings saves.

## Tech stack

- **React 19** + **TypeScript** (strict), **Vite 8**, **React Router v7**
- **Tailwind CSS 3** + CSS variables and design tokens (`src/design/`, `src/styles/index.css`)
- **Clerk** (`@clerk/clerk-react`): every API call sends the session JWT as `Authorization: Bearer`
- **Charts:** TradingView `lightweight-charts` (via `src/design/charts/`)
- **Broker connect:** `react-plaid-link`, Kite OAuth
- **Tests:** Vitest + Testing Library. **Lint:** ESLint with zero warnings allowed.
- **Icons:** Icons8 Line Awesome via `react-icons/lia` (`AppIcon` in `src/design/Icons.tsx`)

## Prerequisites

- **Node.js** `^20.19.0`, `^22.12.0` or `>=24` (Vite 8 engines; CI uses Node 22)
- npm (lockfile is `package-lock.json`; do not use yarn)
- Backend API (`portfolio-ai-backend`) reachable from the browser
- Clerk application (publishable key)

## Setup

```bash
git clone https://github.com/azilpelwar/portfolio-ai-frontend.git
cd portfolio-ai-frontend
npm ci
cp .env.example .env.local
# Edit .env.local with real values — never commit it
npm run dev
```

App: [http://localhost:3000](http://localhost:3000). The port is fixed because OAuth redirect URIs are registered for `:3000`.

Full env docs: [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## Scripts

| Script | Command | Notes |
|--------|---------|--------|
| Dev | `npm run dev` or `npm start` | Vite on port **3000** (`strictPort`) |
| Typecheck | `npm run typecheck` | `tsc -b --noEmit` |
| Lint | `npm run lint` | ESLint flat config, `--max-warnings 0` |
| Test | `npm test` | Vitest |
| Build | `npm run build` | `tsc -b && vite build` → **`build/`** |
| Preview | `npm run preview` | Serve production build on port 3000 |
| CI gate | `npm run ci` | `typecheck && lint && test && build` |

## Project structure

```
index.html
vite.config.ts
public/                # favicon, logos, manifest, media/ (product tour video + captions)
src/
  main.tsx
  app/                 # App shell, routes, layout, ProtectedRoute, nav items
  config/              # env.ts (only file that reads import.meta.env), brokers.ts
  lib/api/             # apiRequest client (auth header + retry), errors, jwt
  services/            # thin API wrappers per domain
  contexts/            # Auth, Currency, Portfolio, Theme providers
  hooks/  types/  utils/
  design/              # tokens, BrandMark, Icons, chart theme, PageShell
  components/ui/       # shared primitives (Button, Card, Modal, EmptyState, …)
  features/            # auth, marketing, overview, portfolio, brokers,
                       # bank, spending (+ kiosk), family, chat, settings
  styles/index.css
```

Import alias: `@/*` → `src/*`. Features must not import other features.

## Environment variables

Names keep the CRA-era `REACT_APP_*` prefix. Vite loads them via `envPrefix: 'REACT_APP_'`. Only `src/config/env.ts` reads `import.meta.env`.

| Variable | Required | Description |
|----------|----------|-------------|
| `REACT_APP_CLERK_PUBLISHABLE_KEY` | yes | Clerk publishable key (`pk_test_…` / `pk_live_…`) |
| `REACT_APP_API_BASE_URL` | yes | Backend API Gateway base URL. The chat uses `/chat`, `/chart`, `/chat/confirm`, `/conversations` and `/memories` under it |
| `REACT_APP_PLAID_ENV` | no | `sandbox` \| `development` \| `production` (shows a sandbox badge when `sandbox`) |

Template: [`.env.example`](.env.example).

## Auth

- Sign-in / sign-up use Clerk (`/login`, `/signup`). The landing page has a Sign in button.
- API requests send `Authorization: Bearer <Clerk session JWT>` through `apiRequest` in `src/lib/api/client.ts`.
- There is **no** `X-User-ID` header. The backend reads the user only from the verified token.

## Deployment (S3 + Cloudflare)

1. Set production env vars at **build time** (Vite inlines `REACT_APP_*`).
2. `npm run build`. Artifacts land in **`build/`** (not `dist/`).
3. Sync `build/` to the S3 bucket. Give `build/assets/` a long cache, upload `.vtt` captions as `text/vtt`, and upload `index.html` last with `no-cache`.
4. SPA fallback to `index.html`. Update Clerk / Kite / Google OAuth redirect URLs for the production origin.

Only the repo owner deploys.

## How it was built

- **Planning:** specs, an API contract, milestones and a decision log were written in a Claude Project and Notion.
- **AI chat UI (milestones M0–M10):** first built by four Grok bots (Lead, Backend, Frontend, Tester) through milestone PRs into `feat/ai-agent`. When those credits ran out, Cursor finished the remaining milestones on the same branch.
- **Review and release:** Claude reviewed and ran live QA. The owner merged `feat/ai-agent → main` and deployed.
- **Where to look:** [`docs/agent-build-log.md`](docs/agent-build-log.md), [`AGENTS.md`](AGENTS.md), `.cursor/rules/`, and the PR history.

## Documentation

| Doc | Topic |
|-----|--------|
| [AGENTS.md](AGENTS.md) | Orientation, definition of done, guardrails |
| [docs/CONFIGURATION.md](docs/CONFIGURATION.md) | Env vars, Vite, Clerk auth |
| [design_system.md](design_system.md) | Visual system source of truth |
| [docs/DESIGN_SYSTEM_GUIDE.md](docs/DESIGN_SYSTEM_GUIDE.md) | UI primitives |
| [docs/KITE_INTEGRATION.md](docs/KITE_INTEGRATION.md) | Kite OAuth + sync |
| [docs/MULTI_BROKER_SUPPORT.md](docs/MULTI_BROKER_SUPPORT.md) | Broker config / Plaid + Kite |
| [docs/DATA_FORMATS.md](docs/DATA_FORMATS.md) | API payload shapes |
| [docs/SPENDING_DASHBOARD.md](docs/SPENDING_DASHBOARD.md) | Spending dashboard, kiosk / fridge tablet setup |
| [docs/e2e-checklist.md](docs/e2e-checklist.md) | Manual end-to-end checklist |
| [docs/agent-build-log.md](docs/agent-build-log.md) | AI chat build log |

## License

Proprietary. All rights reserved. The source is public to read; no license is granted to reuse it.

## Author

**Ankur Zilpelwar** · [@azilpelwar](https://github.com/azilpelwar)
