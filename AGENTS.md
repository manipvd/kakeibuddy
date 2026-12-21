# KakeiBuddy — notes for agents and contributors

Rebuild of the KakeiBuddy personal-finance app (old codebase lives at `E:\bw` for
reference only — never import its source). Architecture follows `E:\projects\studio-os`.

This project uses AI-DLC (Claude Code harness): `.claude/` holds the workflow
shell and `aidlc/spaces/default/memory/` holds the layered project rules
(`project.md`, `team.md`) that AI-DLC stages load. `AGENTS.md` remains the
engineering guide; when they overlap, AGENTS.md wins for code conventions and
the memory files win for workflow practice.

## Commands (run from the repo root)

- Install: `pnpm install` (pnpm is pinned via `packageManager`; use Corepack)
- Verify everything: `pnpm format:check && pnpm lint && pnpm turbo run build typecheck test`
- One project: `pnpm turbo run test --filter=@kbuddy/<name>`
- Local stack: `pnpm setup:env && pnpm infra:up && pnpm db:migrate && pnpm dev`

## Conventions

- Everything is ESM (`"type": "module"`); relative imports in Node packages need the `.js` suffix.
- TypeScript is pinned to 6.0.x.
- New dependencies must be at least 7 days old; `minimumReleaseAge` in `pnpm-workspace.yaml`
  enforces this. Do not lower it.
- Packages build to `dist/` and are consumed built.
- Backend services use `@kbuddy/service-kit` for auth, the error format, logging and events
  rather than re-implementing them. The user ID everywhere is the OIDC `sub` claim.
- API contracts live in `@kbuddy/types`; service DTOs `implements` them so drift fails typecheck.
- Error codes are shared constants in `@kbuddy/types` (`ERROR_CODES` / `ErrorCode`). Services throw
  `AppError`s with them; never invent string literals.
- Transient user feedback goes through `useToast()` from `@kbuddy/ui-web`; `Alert` is for
  persistent inline states.
- Each service owns its database. Never query another service's tables; use its API or events.
- Money amounts are integer minor units (`*Minor` fields); never floats.
- Transactions carry `occurredOn` (server-local calendar date), not a UTC timestamp.
- Tenancy: a household is an organization; a ledger is a workspace. Household-scoped
  authorization goes through organization-service; non-members get 404, not 403.
- Categories may carry a `kakeiboPillar` (`needs`/`wants`/`cultural`/`unexpected`).
- Loan accounts (type `loan`/`credit_line`/`mortgage`) carry a **negative** balance =
  amount still owed; create them with a negative opening balance equal to the principal.
  Marking a loan installment paid posts a finance `transfer` from a funding account into
  the loan account (balance rises toward zero); unmarking deletes that transaction. The
  schedule entry stores `paidFromAccountId`/`transactionId` for traceability.

## Service-to-service calls

Endpoints under `/v1/internal/*` on a service's own port are never routed through the
gateway. They are `@Public()` and guarded by the shared `INTERNAL_SERVICE_KEY` env var,
sent as the `x-service-key` header (unset key disables the endpoints entirely). Use them
for scheduler/system work that has no user token — e.g. budget-service's recurring-rule
sweep calls finance-service `POST /v1/internal/finance/organizations/:orgId/workspaces/:workspaceId/transactions`
and organization-service `GET /v1/internal/workspaces/:workspaceId` to resolve workspace → org.
Keep the same key value in every service's `.env`.

## Keycloak clients

Every user-facing client must carry the `kbuddy-api-audience` protocol mapper
(`oidc-audience-mapper`, custom audience `kbuddy-api`) — without it the issued tokens lack
`aud: kbuddy-api` and every service rejects them with UNAUTHENTICATED. `--import-realm` only
applies on first boot; mirror any admin-console changes into
`infrastructure/keycloak/kbuddy-realm.json`.

## Database changes

1. Edit `prisma/schema.prisma` in the owning service.
2. With infrastructure running: `pnpm --filter @kbuddy/<service> db:migrate:dev --name <change>`.
3. Commit the generated migration. `src/generated/` is build output and is not committed.

## Adding a backend service

Copy the shape of `services/organization-service`, add its database to
`infrastructure/postgres/init/01-databases.sql`, and register its route prefixes in
`services/api-gateway/src/app.module.ts`.

## Mobile app (`apps/mobile`, Expo SDK 57)

- Expo Router routes live in `src/app/`; non-route code in `src/lib/` and `src/components/`.
- Auth is Keycloak PKCE via `expo-auth-session` against the `kbuddy-mobile` public client
  (`kbuddy://auth` redirect). Tokens persist in `expo-secure-store`; `src/lib/tokens.ts`
  refreshes them transparently and clears the session on failure.
- The app talks to the API gateway directly (`EXPO_PUBLIC_API_URL`, default
  `http://localhost:4100`, paths mounted under `/api`). On a physical device set
  `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_KEYCLOAK_URL` to the dev machine's LAN IP —
  `localhost` resolves to the device itself. Rebuild/restart Metro after changing them.
- Org/workspace selection is persisted in SecureStore; the root layout gates routes by
  session status (`signed-out` → `/sign-in`, `needs-workspace` → `/select-workspace`).
- Commands (in `apps/mobile`): `npx expo start`, `npx expo lint`, `npx tsc --noEmit`,
  `npx expo-doctor`. Install native deps with `npx expo install`, workspace packages with `pnpm add`.

## Local app (`apps/local`, Expo SDK 57)

- Fully on-device: no auth, no gateway, no `@kbuddy/api-client`. Persistence is `expo-sqlite`
  (`kakeibuddy-local.db`) via `src/lib/db.ts`; `src/lib/store.tsx` (`LocalProvider`/`useLocal`)
  holds accounts/categories/transactions in memory and mirrors finance-service balance effects
  (expense −, income +, transfer moves; edits reverse-then-apply; deletes restore).
- Schema mirrors the finance Prisma models (single implicit workspace); system kakeibo
  categories are seeded on first launch. Money stays in integer minor units; `occurredOn` is a
  local `YYYY-MM-DD` (`localDate()` in `db.ts` — never `toISOString`, which is UTC).
- Routes: tabs Home/Accounts/Activity/Budget (kakeibo month view) + `/account-form` and
  `/transaction-form` modals (`?id=` for edit). Transaction type/account/transfer account are
  immutable after creation — same rule as the API.
- Same Expo rules as `apps/mobile` (see `apps/mobile/AGENTS.md`).

## Roadmap

1. Monorepo scaffold + shared packages (done)
2. identity-service, organization-service, api-gateway, web app shell (done)
3. finance-service + web screens (accounts, transactions, dashboard) (done)
4. budget-service (kakeibo, budgets, goals, recurring + scheduler, loans)
   - web screens (done)
5. capture-service (SMS/receipt-text → transaction drafts → confirm to ledger)
   - `/import` web screen + image upload (done)
6. `mobile/` Expo app (online) — auth, workspace picker, home/accounts/activity/import/settings (done)
   - home screen shows spending insights card
7. capture-service OCR (receipt_image via tesseract.js, `OCR_*` env) + `GET /v1/budget/insights`
   spending insights — web `/insights` page (done)
8. `apps/local` — fully on-device Expo app, SQLite ledger, no backend (done)
