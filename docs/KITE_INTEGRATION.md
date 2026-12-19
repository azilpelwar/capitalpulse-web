# Kite Broker Integration — Frontend

OAuth-based Zerodha Kite Connect flow and holdings sync for CapitalPulse.

## Architecture (current tree)

| Piece | Path |
|-------|------|
| Kite API calls | `src/services/broker/kite.ts` (facade: `src/services/broker/index.ts`) |
| Status | `src/services/broker/status.ts` |
| Connection UI | `src/features/brokers/KiteConnectionCard.tsx` |
| OAuth callback | `src/features/brokers/KiteOAuthCallback.tsx` |
| Connections page | `src/features/connections/ConnectionsPage.tsx` (Investments bucket) |
| Routes | `src/app/routes.tsx` — `/auth/broker/callback` |
| Config | `src/config/brokers.ts` (`kite` entry) |
| HTTP + auth | `src/lib/api/client.ts`, `src/lib/api/auth.ts` |

### API endpoints

- `POST /broker/kite/auth` — start OAuth
- `POST /broker/kite/callback` — exchange request token
- `GET /broker/kite/holdings` — sync holdings
- `DELETE /broker/kite/disconnect` — disconnect
- `GET /broker/status` — connection status

### Auth headers

All broker calls use Clerk JWT via `getAuthHeaders()`:

- `Authorization: Bearer <session token>`
- `Content-Type: application/json`

There is **no** `X-User-ID` header.

## OAuth user journey

1. User opens **Connections** (`/connections`) → Add connection → Zerodha (India), or Connect on the Kite card.
2. Frontend calls `POST /broker/kite/auth` → redirects to Kite `auth_url`.
3. Kite redirects to `/auth/broker/callback?request_token=…&state=…`.
4. `KiteOAuthCallback` posts the callback to the backend, may auto-sync, then navigates to `/portfolio` (or shows error actions).
5. User can sync / disconnect from the Kite card on Brokers.

Register the callback URL with Kite for both local (`http://localhost:3000/auth/broker/callback`) and production origins.

## Configuration

| Variable | Role |
|----------|------|
| `REACT_APP_API_BASE_URL` | Backend base (Kite paths appended) |
| `REACT_APP_CLERK_PUBLISHABLE_KEY` | Required for authenticated calls |

Dev server port is **3000** (`vite.config.ts` `strictPort`).

## Security notes

- No Kite API secrets in the frontend; token exchange is backend-only.
- OAuth `state` / request token validated server-side.
- HTTPS in production; sanitize user-facing errors.

## Testing checklist

- [ ] Connect → authorize → callback success → portfolio refresh
- [ ] User cancels OAuth → error UI
- [ ] Sync / disconnect / reconnect
- [ ] Cold load of callback with Clerk session ready
- [ ] Mobile viewport

## Related

- [MULTI_BROKER_SUPPORT.md](./MULTI_BROKER_SUPPORT.md) — Plaid + adding brokers
- [CONFIGURATION.md](./CONFIGURATION.md) — env vars
