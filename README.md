# Tempo Ride

Public site: [www.temporide.app](https://www.temporide.app). Use `PUBLIC_SITE_URL` from [lib/public-site.ts](lib/public-site.ts) for public links.

Tempo is an indoor cycling app. Choose a workout or Free ride, connect
your trainer, ride, and save. Review the recording in My activities and post
it to Strava if you want.

## Start locally

1. Use Node 26 (`.nvmrc`) and the pnpm version pinned in `package.json`; run `pnpm run setup` (plain `pnpm setup` is a pnpm built-in).
2. Copy `.env.example` to `.env`; configure PostgreSQL `DATABASE_URL`, direct
   `DIRECT_URL`, `AUTH_SECRET` and `AUTH_URL`.
3. Run `pnpm db:migrate`, then `pnpm dev`.
4. Sign up for a fresh personal account. Optional demo seeding **deletes existing data**.

The [operations runbook](docs/OPERATIONS.md) covers runtime requirements,
commands, Neon/Vercel, demo accounts, recovery and Strava.
`pnpm build` deploys migrations before building; it is not a database-free check.
Check a change with `pnpm verify` (`pnpm verify:fast` skips the build; `pnpm verify:full` is the pre-push gate with database, browser and desktop checks); see [verification](docs/VERIFICATION.md).

## Documentation map

| Document | Purpose |
|---|---|
| [AGENTS.md](AGENTS.md) | Shared contributor/agent rules and reading order |
| [PRODUCT.md](PRODUCT.md) | Product scope, MVP priority and constraints |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Routes, service owners, data and extension boundaries |
| [DESIGN.md](DESIGN.md) | Durable visual and interaction contract |
| [Real rides](docs/REAL-RIDES.md) | Ask for a loop of X km in area Y. Authoring requires access to an already mapped area in `norway-map`. Committed rides work independently. |
| [Operations](docs/OPERATIONS.md) | Setup, environment, deployment and integrations |
| [UI SDK integration](docs/UI-SDK.md) | Shared interaction owners, pinned SDK docs and browser acceptance |
| [Device and Strava simulators](docs/SIMULATORS.md) | Virtual trainer, sensors and Strava for local testing |
| [Verification](docs/VERIFICATION.md) | Repeatable automated, database, browser and device acceptance |
| [Current status](docs/agent-workspace/CURRENT-STATUS.md) | Latest recorded evidence and unresolved gates |
| [Work index](docs/agent-workspace/WORK-INDEX.md) | Capability-to-owner lookup and active work |

Source and tests override docs. Each topic has one authoritative home; status
is a snapshot, not a changelog. Tool entry points link here instead of copying rules.

### Design Work

Use this order for interface work:

1. Read `DESIGN.md` for durable visual rules and reusable component patterns.
2. Read `app/globals.css` for the implemented semantic tokens and state colors.
3. Reuse owners in `components/ui.tsx`, `components/tempo/`, `AppShell`, and
   `components/workout-creator/` before adding route-local styles.

If code and `DESIGN.md` disagree, verify the code and tests first, then update
the design contract when the difference is a durable system rule.

## Demo Accounts

The seed command creates these local accounts:

| Name | Email | Password |
|---|---|---|
| Mara Holt | `mara@demo.local` | `demo1234` |
| Jonas Berg | `jonas@demo.local` | `demo1234` |
| Sofie Lind | `sofie@demo.local` | `demo1234` |

## Commands

```bash
pnpm dev
pnpm test
pnpm test:db
pnpm typecheck
pnpm check:deadcode
pnpm lint
pnpm build
pnpm db:migrate
pnpm db:setup
pnpm db:push
pnpm db:seed
```

Use `pnpm db:migrate` (Prisma `migrate deploy`) to apply the checked-in
migrations in `prisma/migrations`; `pnpm build` runs the same deploy step.
`pnpm db:setup` migrates and then seeds demo data. `pnpm db:push` syncs the
schema without migration history and may reset local data, so use it only for
throwaway databases.
