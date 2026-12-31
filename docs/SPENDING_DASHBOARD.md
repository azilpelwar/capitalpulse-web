# Spending dashboard and kiosk mode

A personal "where is my money going" view of credit card spending, by category and card.

- **Signed-in page:** `/spending` (nav item **Spending**).
- **Wall tablet / phone widget:** `/kiosk` — public, read-only, no Clerk sign-in. Authenticates with a widget token.

## Where the data comes from

The backend reads transactions on credit cards and chequing/savings accounts from **Plaid** a few times a day. Banks Plaid can't link come from **Gmail bank alert emails** (checked every 10 minutes) and **imported statements** (CSV or PDF), both under `src/features/gmail/`, plus **iPhone captures** (Apple Pay taps and bank texts sent by an Apple Shortcut, set up in Settings, `src/features/iphone/`); the backend dedupes them against Plaid and rows show an Email, Statement or Phone badge, categorises them, and serves one summary (`SpendingSummary` in `src/features/spending/contract.ts`). Totals are in the summary's primary currency; other currencies are listed separately and never added in. Card data can be a few hours behind the bank; the page shows when each source last synced.

| Endpoint | Auth | Used by |
| --- | --- | --- |
| `GET /spending/summary?tz=` | Clerk | Spending page |
| `PUT /spending/merchant-category` | Clerk | Category dropdown on a purchase (applies to every purchase from that merchant) |
| `POST/GET /spending/widget-tokens`, `DELETE /spending/widget-tokens/{id}` | Clerk | Fridge tablet & phone widget section (Settings) |
| `POST /plaid` with `purpose: 'spending'` / `sync_transactions` | Clerk | Connect a card, Sync now |
| `GET /spending/widget?tz=` + `X-Widget-Token` header | widget token | Kiosk page |

## Setting up a fridge tablet

1. On **Settings**, under **Fridge tablet & phone widget**, name the link (e.g. "Fridge tablet") and click **Create link**. Copy it now: it is shown once.
2. Open the link on the tablet. The token is in the URL hash (`/kiosk#t=…`), so it is not sent to the server or CDN logs. The page saves it on the device and removes it from the address bar; reloading `/kiosk` keeps working.
3. Lock the tablet to the page:
   - **Android:** [Fully Kiosk Browser](https://www.fully-kiosk.com/) — set the start URL to the link, turn on *Keep screen on*, and optionally *Screen off / on schedule* for the night.
   - **iPad:** open the link in Safari, *Share › Add to Home Screen*, open it from the home screen, then turn on *Settings › Accessibility › Guided Access* and triple-click to lock. Set *Settings › Display & Brightness › Auto-Lock* to *Never* while docked.
4. Keep it powered. The page asks for a Screen Wake Lock (re-acquired when the tab comes back) and hides the cursor after a few seconds; kiosk apps are the reliable way to keep the screen on.

The kiosk refreshes every 5 minutes and whenever the tab becomes visible. It follows the device's light or dark setting (`?theme=light` or `?theme=dark` pins one), adapts to portrait and landscape, and shows:

- today, the last 7 days and the month so far, with the change from the period before;
- the month by category (ring and list, data colours). Rows always add up to the month: the last one sums the categories that don't fit;
- spend on each of the last 30 days with the average day, and as many dated purchases as fit;
- on a tablet everything fits one screen in both orientations; on a phone the page scrolls (`src/features/spending/KioskViews.tsx`, sizes in `.cp-kiosk` in `index.css`);
- a warning banner when the newest card sync is older than 6 hours (or a card needs reconnecting);
- an error banner that keeps the last good numbers on screen when a refresh fails.

When it can't load, the text names the cause:

| Answer | Title | Meaning |
| --- | --- | --- |
| 401 / 403 | This display link no longer works | link revoked or incomplete |
| 404 | Display links are switched off | `SPENDING_WIDGET_ENABLED` is not `true` in the deployed backend |
| any other error status | CapitalPulse has a problem | backend error; see its logs |
| none | Can't reach CapitalPulse | device offline, or the API is unreachable |

## Phone home-screen widget

Use the **compact** link from the same panel (`/kiosk?compact=1#t=…`): today, month to date, the top categories and the last 3 purchases on one small card. Open it on the phone and *Add to Home Screen*.

## Security

Anyone holding a link can read your totals, merchant names and categories (read-only; it can't change anything). Only open it on your own devices. Revoke a link from the panel if a device is lost; the kiosk then shows that the link no longer works.

## Redesigned page: date range, comparison, recurring charges, insights

The `/spending` page now draws from four requests (contract: backend `docs/UI_REDESIGN_API.md`,
types in `src/features/spending/periodContract.ts`, client in `src/services/spendingPeriod.ts`):

| Request | Used for | If it answers 404 (not deployed) | If it fails otherwise |
| --- | --- | --- | --- |
| `GET /spending/summary` | freshness line, empty state, the fallback view | n/a | the page's error with "Try again" |
| `GET /spending/period` | everything about the chosen range and its previous period | the page shows this month from the summary; the date range control is hidden | a notice with "Try again"; this month from the summary meanwhile |
| `GET /spending/review` | Overview: invested part, biggest purchases, income by payer, investments, missing statements | those parts are left out | same as 404 |
| `GET /spending/recurring` | "Worth a look" cards, "Recurring and subscriptions" | both sections are left out | a one-line note with "Try again" |

- `spendingView.ts` turns either answer into one `SpendingView`; the components only know that shape.
- Insight sentences are templates in `spendingInsights.ts`, one per flag kind, filled through
  `formatMoney` so "hide amounts" masks them. A kind without a template renders with the generic
  sentence. Dismiss stores the flag id, "Don't show this kind again" stores the kind
  (`useInsightPreferences`).
- "Plan to cancel" calls `POST /spending/recurring/cancel-plan`. Nothing is cancelled anywhere.
- Each recurring row says how many charges it is based on (`chargeCount`). "Not a subscription" (in a
  row's review) hides that series: the key `not_subscription:<series id>` is saved as a dismissed
  insight (`POST /insights/preferences`), so it syncs across devices and comes back with the row's
  "Show again" or Settings > "Restore dismissed insights". The backend reads the key: `GET
  /spending/recurring` leaves the series, its upcoming charge and its flags out, keeps it out of
  `savings`, and lists it in `hidden` (which feeds "Show again"); the page asks for the response again
  after hiding or restoring. `withoutHiddenSeries` still does the same filtering in the web app, for the
  moment before that response and for a backend without `hidden`.
- Three tabs: **Overview** (earned, spent, saved and where the income went, "Needs your answer", trend, top spending, income, investments, latest), **Transactions**
  (every transaction, how it counts, search and filters, the rules) and **Recurring**.
- `GET /spending/transactions` feeds the list, the latest ones and, with `view=attention`, the questions
  (types in `transactionContract.ts`, client in `src/services/spendingTransactions.ts`). `PUT` on the same
  path saves how one transaction, or everything with its name, counts; the page then reloads its figures.
  The words for each kind and reason are in `countsAs.ts`; an unknown reason gets the general sentence.
- "Needs your answer" (`NeedsAnswer.tsx`) holds only what changes a figure: unsure transactions,
  suggested matches, missing statements and sources that need a reconnect. It is not on the page when there is nothing to ask.
- A search covers every date. `transactionFilters.ts` turns the filters into the request and reads a link:
  `/spending?tab=transactions&from=&to=&type=&category=&merchant=`.
- The account list (`AccountFilter.tsx`) only changes what this page shows. The hidden accounts' ids are kept in this
  browser (`useExcludedAccounts.ts`) and sent as `exclude` with each request of the page; nothing is saved
  on the backend. While accounts are hidden the AI wording of the insights is not asked for, because it is kept for
  the whole picture.
- Bank logos come from the connections catalog through `useInstitutionLogos` (`features/connections`).
  Merchant logos only come from a `logoUrl` in the response; no outside logo service is called.
- The Overview works for any dates. `overviewMath.ts` holds its rules: with a statement missing in the range or
  the one before, nothing is compared; the parts of the income bar always add up to the income; a statement is
  asked for when it lies between two others or is more than 35 days late.
- The trend has bars by day, week or month. By day and week, merchants with a repeating charge are left out and
  the sum is stated; by month income is drawn too. Bars in which a statement is missing are striped and don't
  count towards averages.
- Preview: `/dev/app/spending`, `?scenario=legacy` (endpoints answer 404), `?scenario=empty`.
