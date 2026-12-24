# Agent Operating Guide

Read `README.md`, `docs/agent-workspace/CURRENT-STATUS.md`, and
`docs/agent-workspace/WORK-INDEX.md` before non-trivial work. Read
`ARCHITECTURE.md` when changing routes, services, Prisma, or authentication.
Read `PRODUCT.md` and `DESIGN.md` for product or interface work.

The same rules apply to every model and tool. Keep task scope, acceptance and
blockers explicit; do not maintain separate instructions by model family.
Setup commands live in `docs/OPERATIONS.md`; repeatable acceptance lives in
`docs/VERIFICATION.md`. Consult the relevant section rather than copying it.

## MVP Priority

Follow PRODUCT.md. Complete the indoor ride loop from a fresh account through workout selection,
trainer setup, recording, saving and review.
Preserve account ownership and authorization boundaries in shared changes.

## Operating Rules

- Source code and tests override documentation when they disagree.
- Inspect the existing service owner before adding business logic to a route or component.
- Keep route handlers thin and keep Prisma-backed behavior in `lib/` services.
- Use `pnpm`; do not introduce another package manager.
- Preserve unrelated worktree changes. Never reset or checkout files to discard them.
- Do not claim browser or production verification unless it was actually run.
- For interface work, treat `DESIGN.md` as the durable visual contract, verify
  tokens in `app/globals.css`, and inspect shared component owners before adding
  route-local styles.

## Coordination

- Update `CURRENT-STATUS.md` when verified behavior, risks, or gates change.
- Update `WORK-INDEX.md` when a capability or its owner changes.
- For active multi-step work, create a dated task from `docs/agent-workspace/tasks/TEMPLATE.md` and list it in the index.
- Remove a completed task brief after its result is reflected in current status and the index. Task files are not an archive.
- Put durable product, architecture, or visual rules in `PRODUCT.md`, `ARCHITECTURE.md`, or `DESIGN.md`. Do not recreate a history or decisions archive.

## Rides on real streets

For “a loop of X km in area Y”, follow [Real rides](docs/REAL-RIDES.md).
Authoring needs local access to `norway-map` and a checked, mapped area there.
Use `pnpm ride:make <area> --km N` here. Definitions live in `lib/ride/loops/`.
Refresh an existing loop with `pnpm ride:import <id>`. Never edit locked output
by hand. Committed rides run and test independently of the map checkout.

## Verification

Run the smallest relevant checks while iterating (`pnpm verify:fast` covers the
fast ones). Before finishing a code change, run `pnpm verify`; it must pass. It
never migrates a database. Before pushing, run `pnpm verify:full` (database,
browser and desktop checks; there is no hosted CI). Then record the actual result in the current status document. For prose-only
changes, check references/source accuracy and `git diff --check`; application
tests and a migration-bearing build are not required.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
