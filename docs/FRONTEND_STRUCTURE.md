# STRUCTURE.md — StockPilot 360 (`client/`)

Strict folder structure and file placement guide for AI agents working inside `client/`.
**Rule:** Before creating or moving any file, check this document so the architecture stays clean and consistent.

---

## 1. Directory Map & Purpose

```text
client/
├── e2e/                        # End-to-end test docs & specs
├── prisma/                     # Database schema & SQL migrations (Prisma v7)
│   ├── migrations/             # Committed migration files — never edit old migrations
│   └── schema.prisma           # Single source of truth for Prisma models
├── public/                     # Static assets (images, icons, logos)
├── src/
│   ├── app/                    # Next.js App Router (routes, layouts, loading/error boundaries)
│   │   ├── (auth)/             # Public auth pages: login, register, forgot-password
│   │   ├── (tenant)/           # Authenticated company workspace (dashboard, products, warehouses, etc.)
│   │   ├── admin/              # Super Admin platform pages (SA role only)
│   │   ├── api/auth/[...all]/  # Better Auth catch-all route handler
│   │   ├── auth/               # Legacy/extra auth routes (prefer `(auth)/` for new auth pages)
│   │   ├── dashboard/          # Route loading boundary (`loading.tsx`)
│   │   ├── onboarding/         # Route loading/error boundaries
│   │   ├── globals.css         # Tailwind v4 global styles & theme tokens
│   │   ├── layout.tsx          # Root layout
│   │   └── page.tsx            # Public landing page
│   ├── components/             # Shared/reusable UI components
│   │   ├── ui/                 # Primitive design-system components (Button, Input, Modal, Table, Skeleton, EmptyState, ConfirmDialog)
│   │   ├── layout/             # App chrome & navigation (AppShell, Sidebar, Topbar, RoleGuard, ThemeToggle, HomeNavbar)
│   │   ├── charts/             # Reusable chart wrappers (BarChart, TrendChart, ChartContainer)
│   │   ├── home/               # Landing page sections (Hero, Features, Workflow, Pricing/FAQ, Footer, etc.)
│   │   ├── dashboard/          # Dashboard UI components (legacy/mirrored with `features/dashboard/`)
│   │   └── onboarding/         # Onboarding UI components (legacy/mirrored with `features/onboarding/`)
│   ├── features/               # Domain/feature modules (business-module code lives here)
│   │   ├── audit/              # Audit log module
│   │   ├── auth/               # Auth helpers & UI
│   │   ├── dashboard/          # Dashboard feature module
│   │   ├── finance/            # FIFO/WAC, COGS, profit, payables
│   │   ├── intelligence/       # Low-stock, reorder, expiry, dead stock
│   │   ├── onboarding/         # Company onboarding wizard
│   │   ├── procurement/        # Suppliers, POs, GRN, supplier payments
│   │   ├── products/           # Products, categories, SKU, CSV import/export
│   │   ├── sales/              # Sales orders, reservations, dispatch, backorders
│   │   └── warehouses/         # Godowns, bins, transfers, stock counts
│   ├── generated/prisma/       # AUTO-GENERATED Prisma client — DO NOT EDIT MANUALLY
│   ├── hooks/                  # Shared React hooks (useDebounce, usePagination, useToast)
│   ├── lib/                    # Core utilities, auth, DB client, API wrappers, validation
│   │   ├── api/                # Frontend API client & module API functions (client.ts, organizations.api.ts)
│   │   ├── validation/         # Zod validation schemas (organization.schema.ts)
│   │   ├── auth.ts             # Better Auth server config
│   │   ├── auth-client.ts      # Better Auth browser client
│   │   ├── dashboard.ts        # Dashboard data/helpers
│   │   ├── env.ts              # Environment variable validation/access
│   │   ├── formatters.ts       # Currency (৳), date, number formatting helpers
│   │   ├── permissions.ts      # RBAC permission keys matching backend
│   │   └── prisma.ts           # Prisma client singleton
│   └── types/                  # Shared TypeScript interfaces & types (index.ts, organization.ts)
├── .env.example                # Environment variable template (never put real secrets here)
├── AGENTS.md                   # AI agent rules & business requirements
├── eslint.config.mjs           # ESLint configuration
├── next.config.ts              # Next.js configuration
├── prisma.config.ts            # Prisma configuration
├── package.json                # Dependencies & scripts
├── tsconfig.json               # TypeScript configuration
└── README.md                   # Setup & run instructions
```

---

## 2. Where to Put New Files (Strict Rules for AI)

| What you are creating | Put it here | Never put it here |
|---|---|---|
| New page / route | `src/app/(tenant)/<module>/page.tsx` (or `(auth)/` / `admin/`) | `src/components/` or `src/features/` |
| Feature-specific UI component | `src/features/<module>/` (export from `index.ts`) | `src/components/ui/` |
| Generic reusable UI primitive | `src/components/ui/` | `src/features/<module>/` |
| Layout / nav / guard component | `src/components/layout/` | `src/components/ui/` |
| Chart wrapper | `src/components/charts/` | `src/features/<module>/` |
| API fetch functions for a module | `src/lib/api/<module>.api.ts` | Directly inside page components |
| Zod validation schema | `src/lib/validation/<module>.schema.ts` | Duplicated inline in forms |
| Shared custom React hook | `src/hooks/use<Name>.ts` | Inside a single feature folder if reused |
| Shared TypeScript type | `src/types/<module>.ts` (re-export from `src/types/index.ts`) | Scattered across random files |
| Formatting helper (date/৳/qty) | `src/lib/formatters.ts` | Reimplemented inside components |
| RBAC permission check / key | `src/lib/permissions.ts` | Hardcoded role strings in JSX |
| Database model change | `prisma/schema.prisma` + new migration | `src/generated/prisma/` |

---

## 3. Known Duplicates — Do Not Make Worse

Currently, these folders overlap in the repo:
1. `src/components/dashboard/` **and** `src/features/dashboard/` both contain `DashboardHeader.tsx`, `OverviewCards.tsx`, `RecentActivity.tsx`.
2. `src/components/onboarding/` **and** `src/features/onboarding/` both contain `OnboardingForm.tsx`, `OnboardingProgress.tsx`, `OrganizationForm.tsx`, `OrganizationTypeSelect.tsx`.
3. `src/app/(auth)/` **and** `src/app/auth/` both exist.

**AI Rule:**
- Do **not** create a third copy of any component or route.
- For new **feature** work (products, warehouses, procurement, sales, finance, intelligence, audit), put module components inside `src/features/<module>/` and keep `src/app/(tenant)/<module>/page.tsx` thin.
- For new **auth** pages, use `src/app/(auth)/`.
- Only consolidate or delete duplicates when the user explicitly asks to clean them up.

---

## 4. Files AI Must Never Touch Directly

- `src/generated/prisma/**` — regenerated automatically by Prisma CLI.
- `prisma/migrations/**` (existing folders) — always create a new migration instead of editing old SQL.
- `next-env.d.ts` — managed by Next.js.
- `package-lock.json` — only updated when installing approved packages.
