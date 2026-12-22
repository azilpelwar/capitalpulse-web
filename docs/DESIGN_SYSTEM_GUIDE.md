# CapitalPulse Design System Guide

> **Visual source of truth:** [`design_system.md`](../design_system.md) (root).  
> This file is the **companion** for component locations and import paths after the TS / `features/` restructure.  
> Do **not** treat the old Tailwind `primary-*` / `accent-*` (cyan) scales as the brand — those are legacy; use `--cp-*` tokens from `design_system.md`.

---

## Tokens & theming

| Concern | Where |
|---------|--------|
| Color / type / layout rules | [`design_system.md`](../design_system.md) |
| JS palette + `withAlpha` | `src/design/tokens.ts` |
| CSS variables | `src/styles/index.css` (`--cp-canvas`, `--cp-card`, …) |
| Icons (`AppIcon`) | `src/design/Icons.tsx` → `react-icons/lia` |
| Icon wells / brand | `src/design/IconWell.tsx`, `BrandMark.tsx` |
| Charts | `src/design/charts/*` (`lightweight-charts`, donut, bar list) |
| Clerk widget theming | `src/design/clerkAppearance.ts` |

---

## UI primitives (`src/components/ui/`)

Import with the `@/` alias:

```ts
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Input, Select, Toggle } from '@/components/ui/Input';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { CurrencySwitch } from '@/components/ui/CurrencySwitch';
import { Alert } from '@/components/ui/Alert';
import { Modal } from '@/components/ui/Modal';
import { NotificationToggle } from '@/components/ui/NotificationToggle';
```

### Button

- **Variants:** `primary` \| `secondary` \| `ghost` \| `danger` \| `accent`
- **Sizes:** `sm` \| `md` \| `lg`
- **Props:** `icon?`, `loading?`, plus native button attrs
- Styles use `bg-cp-accent` / `border-cp-border` / `text-cp-*` (see component source)

### Card / Badge / EmptyState / Modal / Alert

Behaviour and class strings are defined in the component files. Prefer these over ad-hoc bordered boxes when the interaction needs a shared container (`Modal` for forms, `Alert` for error/success banners).

### Icons

```ts
import { AppIcon } from '@/design/Icons';
// Prefer palette colors: accent | muted | gain | loss — not rainbow fills
```

Do not add `lucide-react` for product UI; Line Awesome via `AppIcon` is the system.

---

## Redesign building blocks

Data colours, `Logo`, `SectorIcon` / `CategoryIcon`, `Flag`, `Segmented`, `InsightCard` / `InsightList`, `Treemap`, `BarChart`, the `/dev/app` preview and `npm run ui:check` are documented with examples in [`UI_REDESIGN_FOUNDATIONS.md`](UI_REDESIGN_FOUNDATIONS.md).

---

## App layout locations

| Area | Path |
|------|------|
| Shell / routes | `src/app/` (`App.tsx`, `routes.tsx`, `AppLayout.tsx`, `ProtectedRoute.tsx`, `navItems.ts`) |
| Marketing / landing | `src/features/marketing/` |
| Overview (ex-analytics dashboard) | `src/features/overview/` |
| Portfolio | `src/features/portfolio/` |
| Brokers | `src/features/brokers/` |
| Bank | `src/features/bank/` |
| Family / Chat / Settings / Auth | `src/features/{family,chat,settings,auth}/` |

Features must not import other features. Shared UI stays in `components/ui` + `design`.

---

## Historical note

An earlier version of this guide documented a blue/teal Tailwind palette and `src/components/Common/*` paths. That content was superseded by the Mercury-style token system in `design_system.md` and the R17 folder move. If you find screenshots or copy referring to `primary-500` / Lucide / `Common/Button`, update them to the paths above.
