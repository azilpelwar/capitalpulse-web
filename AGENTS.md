# AGENTS.md — portfolio-ai-frontend

Instructions for coding agents (Cursor, Claude, Codex, etc.) working in this repo. Humans: this is also the fastest orientation.

CapitalPulse is a multi-currency (USD / CAD / INR) portfolio tracker with an AI assistant. This repo is the web app and the marketing site at capitalpulse.app. The API and AI agent live in `portfolio-ai-backend`.

## Stack

- Vite + React 19 + TypeScript (strict). Tailwind + CSS variables (`src/styles/index.css`).
- Auth: Clerk (`@clerk/clerk-react`). API calls carry the Clerk JWT via `src/lib/api/client.ts`.
- Charts: `lightweight-charts`. Broker connect: `react-plaid-link`, Kite OAuth.
- Tests: Vitest + Testing Library. Lint: ESLint (`--max-warnings 0`).
- Hosting: static build on S3 behind Cloudflare, SPA fallback to `index.html`.
- Package manager: **npm only** (no yarn).

## Commands (npm)

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Dev server | `npm run dev` |
| Typecheck | `npm run typecheck` |
| Lint | `npm run lint` |
| Tests | `npm test` |
| Build | `npm run build` (output `build/`) |
| Everything CI runs | `npm run ci` (also runs before every `git push`) |
| UI check (screenshots, sideways scroll, console errors; phone + desktop) | `npm run ui:check` |

`git push` runs these checks first (`.githooks/pre-push`, installed by the install command) and stops if they fail. It takes one to two minutes. Give the push command a timeout of 10 minutes. Open a pull request only after the checks passed.

Tests: `.test.tsx` files run in jsdom, `.test.ts` files in plain Node. A `.ts` test that needs the DOM starts with `// @vitest-environment jsdom`. Tests run in UTC and US English on every machine; `TZ=Asia/Kolkata npm test` tries another time zone, and the suite must pass in any.

Env vars (see `.env.example`; only `src/config/env.ts` reads them): `REACT_APP_API_BASE_URL`, `REACT_APP_CLERK_PUBLISHABLE_KEY`, `REACT_APP_PLAID_ENV`.

## Layout

```
src/
  app/          App shell, routes.tsx, AppLayout, nav items
  features/     One folder per product area
    marketing/  Landing page, waitlist; copy lives in landingContent.ts
    auth/       Login / signup (Clerk)
    overview/   Dashboard: net worth, allocation, performance, exports
    portfolio/  Holdings CRUD
    connections/ Connections page: one Add connection dialog (list from `GET /connections/catalog`, the backend `institutions` table, so adding a bank is a DB row, not a web deploy; catalog.ts maps it: user picks the bank, app picks Plaid / Questrade / Kite / statements+alerts); links bucketed as Investments or Spending
    brokers/    Kite card + Plaid link list used by Connections
    bank/       PARKED, not routed or imported: old Gmail pieces (see its README.md)
    gmail/      Gmail bank alert emails (second spending source next to Plaid) + statement import (CSV/PDF; bankProfiles.ts reads RBC/MBNA/PC Financial with fixed rules; statementCsv.ts finds the table, separator, decimal mark and date order of any other CSV; download steps come from the institutions list)
    iphone/     iPhone Shortcut setup (Apple Pay taps, bank texts) shown in Settings
    questrade/  Questrade personal-token connect panel and Connections card
    cas/        India investments from CAS statements (PAN setup, Kite coverage, CAMS helper, uploads) on Connections
    spending/   Card spending dashboard (/spending) + public token-auth kiosk (/kiosk); widget links live on Settings
    chat/       AI assistant: streaming transport, tool trace, chart cards, confirm cards, conversations
    family/     Family view (UI only — backend not built yet)
    settings/   Settings (saves are TODO)
  components/ui Shared UI primitives
  design/       Design tokens, BrandMark, chart theme, icons
  dev/          DEV-only /dev/app preview: real pages, fixture data, no Clerk (fixtures in dev/fixtures)
  contexts/     Auth, Currency, Portfolio providers
  lib/api/      HTTP client, auth headers, errors
  services/     Thin API wrappers per domain
  types/ utils/ hooks/ config/
public/         favicon.svg / favicon.ico / logo*.png, manifest.json
docs/           Config, data formats, design-system guide, agent-build-log.md, migration notes
```

## Definition of done

1. `npm run ci` passes (typecheck, lint with zero warnings, tests, build).
2. New UI behaviour has a test next to the component (`*.test.tsx`); chat changes update `src/features/chat` tests.
3. UI follows `design_system.md` (one accent, CSS variables, dark + light). No new hard-coded colours.
4. Chat contract changes stay in sync with the backend's `src/agent/contract.ts` (`src/features/chat/contract.ts`).
5. Marketing copy only claims what is live. If a feature isn't wired end to end, mark it `comingSoon` / "In progress".
6. If a screen, button name, step or limit changes, update the matching help article in the backend's `kb/` (its `docs/CHAT_HELP.md` explains how). The chat repeats those articles to users; the backend's `yarn kb:check-ui` finds names that no longer exist.
7. PR description states what changed, how it was tested, and screenshots for visible UI.

## Guardrails (hard rules)

- **Only the owner (Ankur) merges to `main` and deploys.** Agents open PRs into a feature branch.
- **No secrets in git.** `.env.local` is gitignored. The Clerk publishable key is public by design; nothing else secret belongs in the frontend.
- Read env vars only through `src/config/env.ts`.
- All API calls go through `apiRequest` in `src/lib/api/client.ts` (auth header + single retry). No ad-hoc `fetch` to the API.
- Never render raw server error bodies or stack traces to users; show a friendly message.
- Money: always convert through `CurrencyContext` / `utils/fx` before summing across currencies.
- AI writes go through the ConfirmCard flow; the UI never performs a write the user didn't confirm.
- DEV-only routes and mocks (`/dev/chat`, `/dev/app`, `?mockChat=`) must stay behind `import.meta.env.DEV`. Fixture data is invented, never real user data.

## How this was built

- Planning and specs: Claude Project + Notion (spec, API contract, milestones, decision log).
- AI chat UI (milestones M0–M10): first built by a four-bot Grok team (Lead, Backend, Frontend, Tester) via milestone PRs into `feat/ai-agent`; when those credits ran out, Cursor finished the remaining milestones on the same branch.
- Claude reviewed and ran live QA; Ankur reviewed and merged `feat/ai-agent → main` and deployed.
- Log: `docs/agent-build-log.md`.

## More docs

`design_system.md`, `docs/DESIGN_SYSTEM_GUIDE.md`, `docs/UI_REDESIGN_FOUNDATIONS.md` (shared redesign components, `/dev/app` preview, `ui:check`), `docs/CONFIGURATION.md`, `docs/DATA_FORMATS.md`, `docs/e2e-checklist.md`, `docs/KITE_INTEGRATION.md`, `docs/SPENDING_DASHBOARD.md`.
