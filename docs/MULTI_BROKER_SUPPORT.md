# Multi-Broker Support Guide

CapitalPulse supports multiple broker integrations through shared config + feature UI. Scope after migration decisions (D2): **Kite**, **Plaid** (US/CA brokers including Wealthsimple/Questrade via Plaid), and manual holdings. Standalone Questrade/Wealthsimple cards were removed.

## Current broker support

| Broker | Status | Country | Notes |
|--------|--------|---------|--------|
| **Kite (Zerodha)** | Active | India | OAuth + holdings sync |
| **Plaid** | Active | US/Canada | Link flow; institutions list; sync one / sync all |
| Manual | Active | — | Holdings CRUD on Portfolio |

---

## Architecture

### 1. Broker configuration — `src/config/brokers.ts`

```ts
import { BROKER_CONFIGS, getBrokerConfig, getAllBrokers } from '@/config/brokers';
```

Entries today: `kite`, `plaid` (`satisfies Record<BrokerId, BrokerConfig>`).

### 2. UI — `src/features/brokers/`

| File | Role |
|------|------|
| `src/features/connections/ConnectionsPage.tsx` | Connections page: Add connection dialog, Investments and Spending buckets, Plaid env badge |
| `KiteConnectionCard.tsx` / `PlaidInstitutions.tsx` | Kite card; Plaid links filtered by `purpose` |
| `PlaidLink.tsx` / `PlaidInstitutions.tsx` | Plaid Link + institutions |
| `KiteOAuthCallback.tsx` | `/auth/broker/callback` |
| `SyncSettings.tsx` | Stub save (D3) |
| `normalizePlaidAccount.ts` | Account shape helper |

### 3. Services — `src/services/broker/`

| File | Role |
|------|------|
| `kite.ts` | Kite auth / callback / sync / disconnect |
| `plaid.ts` | Link token, exchange, sync, disconnect |
| `status.ts` | `getBrokerStatus` |
| `index.ts` | `brokerService` facade |

HTTP goes through `apiRequest` + Clerk JWT (`src/lib/api/*`). No `X-User-ID`.

### 4. Routes — `src/app/routes.tsx`

- `/brokers` → Brokers page
- `/auth/broker/callback` → `KiteOAuthCallback`

---

## How to add a new broker

1. **Types** — extend `BrokerId` / `BrokerConfig` in `src/types/broker.ts` if needed.
2. **Config** — add an entry in `src/config/brokers.ts`.
3. **Service** — add `src/services/broker/<name>.ts` and export from `index.ts` (follow kite/plaid patterns: thin `apiRequest` wrappers, preserve user-facing error strings).
4. **UI** — card under `src/features/brokers/`; add an option to `AddConnectionModal.tsx` and a card in the right bucket on `ConnectionsPage.tsx`.
5. **Callback route** — only if the provider needs a dedicated redirect; register in `src/app/routes.tsx`.
6. Flip `status: 'active'` when backend is ready.

Do not import across features; keep shared helpers in `services/`, `utils/`, or `components/ui`.

---

## Auth

```ts
// Authorization: Bearer <Clerk JWT>
import { getAuthHeaders } from '@/lib/api/auth';
```

---

## Env

| Variable | Use |
|----------|-----|
| `REACT_APP_API_BASE_URL` | All broker API paths |
| `REACT_APP_PLAID_ENV` | `sandbox` shows sandbox badge on Brokers |
| `REACT_APP_CLERK_PUBLISHABLE_KEY` | Session required for calls |

See [CONFIGURATION.md](./CONFIGURATION.md).

---

## Testing checklist

- [ ] Config entry + types
- [ ] Service methods + error messages
- [ ] OAuth / Link flow end-to-end
- [ ] Sync / disconnect
- [ ] Mobile layout
- [ ] Status indicators

## References

- [Kite Integration](./KITE_INTEGRATION.md)
- Config: `src/config/brokers.ts`
- Services: `src/services/broker/`
- UI: `src/features/brokers/`
