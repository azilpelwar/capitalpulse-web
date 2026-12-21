# Gmail bank tracking: parked

> **Superseded (2026-12-21).** Gmail bank alerts are live again, rebuilt in
> `src/features/gmail/` (connect panel, `/auth/gmail/callback`, Connections card,
> statement import). This folder stays parked and unrouted.

**Status (2026-12-19): parked.** Nothing in this folder is routed or imported by the app.
The owner kept the code for a possible future use (Indian investments, spending).

- The backend Gmail and `/bank/*` endpoints are not deployed (backend `docs/PARKED_GMAIL.md`).
  Every call in `src/services/bank.ts` would fail until they are.
- `/bank-accounts` and `/auth/gmail/callback` redirect to `/connections`.
- The tests here still run in CI so the parked code keeps compiling.

To bring it back: re-enable the backend first, then route `GmailOAuthCallback` at
`/auth/gmail/callback` in `src/app/routes.tsx` and surface `GmailConnectionCard`
from the Connections page.
