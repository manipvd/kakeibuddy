# Project-Level Rules

> Project-specific specialisation and corrections. Loaded after `org.md` and
> `team.md` as strict-additive guidance.
> Populated by practices-discovery and the self-learning loop.
>
> Use sparingly: most teams don't need a project layer. Reach for it
> only when this specific project needs stable, durable guidance beyond the
> team practice (for example, package-specific release checks or an additional
> regression suite for a legacy component).

## Way of Working

KakeiBuddy is a pnpm + Turborepo monorepo: `apps/*` (Next.js `web` on 3010;
Expo `mobile` online client; Expo `local` fully on-device app with SQLite and
no backend), `services/*` (NestJS, one database per service), `packages/*`
(shared types, ui-web, ui-mobile, service-kit, api-client, design-tokens, ...).
`AGENTS.md` at the repo root is the authoritative engineering guide; read it
before any stage that writes code, and follow it over generic advice.

- **Integration branch**: main
- Work on a feature branch off `main`. There is no remote yet; work stays local.
- Never push, force-push or rewrite history without explicit human approval.

## Walking Skeleton

## Testing Posture

Objective gate for every unit: `pnpm format:check && pnpm lint && pnpm turbo run build typecheck test`.
Use the narrowest filter while iterating (`pnpm turbo run test --filter=@kbuddy/<name>`), and
`--concurrency=2` for broad runs on constrained machines. Service tests run on PGlite against the
real migrations and need no Docker. The Expo apps verify with `npx tsc --noEmit`,
`npx expo lint`, and `npx expo export` (Metro bundle) — there is no unit-test setup in `apps/*`.

## Guard Policy

Mode: strict

## Deployment

## Code Style

Prettier + ESLint are the arbiters. ESM everywhere; relative Node imports use the `.js` suffix.
Components consume semantic design tokens, never palette hex values. Money is always integer
minor units; `occurredOn` is a local `YYYY-MM-DD` date. In `apps/local`, dates must use the
`localDate()` helper — never `toISOString()` (UTC).

## Tech Stack

TypeScript 6.0.x (pinned), Next.js App Router, NestJS, Prisma + PostgreSQL, Keycloak (OIDC),
RabbitMQ, Redis, Expo SDK 57 (expo-router, expo-sqlite, expo-secure-store, expo-auth-session),
tesseract.js for receipt OCR. pnpm via Corepack. New dependencies must be at least 7 days old
(`minimumReleaseAge` in `pnpm-workspace.yaml`).

## Decided

<!-- Decisions made in earlier stages that should not be re-asked. -->
<!-- Format: DECIDED: [decision] (Stage [slug], [date]) -->

- DECIDED: household = organization, ledger = workspace (the platform tenancy model maps
  family/shared budgeting onto org/workspace) (intent capture, 2026-12)
- DECIDED: services authenticate to each other with a shared `INTERNAL_SERVICE_KEY`
  (`x-service-key` header) on `/v1/internal/*` endpoints, never proxied by the gateway
  (recurring scheduler work, 2026-12)
- DECIDED: `apps/local` is fully on-device (expo-sqlite, no backend); it does not sync with
  the online platform (roadmap phase 8, 2026-12)

## Scope Overrides

<!-- Custom scope rules for this project. -->

## Forbidden

<!-- Populated by practices-discovery affirmation gate. -->
<!-- Format: - NEVER [behavior] (affirmed [date]) -->

- NEVER lower `minimumReleaseAge` or weaken any security/compliance setting to get a build green (affirmed 2026-12-21)
- NEVER query another service's database tables; use its API or events (affirmed 2026-12-21)
- NEVER commit `.env` files, secrets, or `src/generated/` Prisma output (affirmed 2026-12-21)
- NEVER store secrets in code or scoped settings; PII fields go through `PiiService` encryption (affirmed 2026-12-21)
- NEVER push, force-push, or rewrite history without explicit human approval (affirmed 2026-12-21)
- NEVER use palette hex values in components; consume semantic design tokens (affirmed 2026-12-21)
- NEVER add dependencies younger than 7 days (`minimumReleaseAge` is enforced) (affirmed 2026-12-21)
- NEVER call `npx expo install` alternatives (`npm`/`yarn`/`pnpm add`) for Expo-native deps in `apps/*` (affirmed 2026-12-21)
- NEVER expose `/v1/internal/*` endpoints through the api-gateway (affirmed 2026-12-21)

## Mandated

<!-- Populated by practices-discovery affirmation gate. -->
<!-- Format: - ALWAYS [behavior] (affirmed [date]) -->

- ALWAYS stop for human approval before changing `services/*/prisma/**`, `infrastructure/**`, `infrastructure/keycloak/**`, `packages/types/**` contracts, auth/PII-encryption code, or payment code (affirmed 2026-12-21)
- ALWAYS create schema changes through `db:migrate:dev` and commit the generated migration (affirmed 2026-12-21)
- ALWAYS throw `AppError` with shared `ERROR_CODES` from `@kbuddy/types`; never invent error code strings (affirmed 2026-12-21)
- ALWAYS give new Keycloak user-facing clients the `kbuddy-api-audience` protocol mapper and mirror it into `infrastructure/keycloak/kbuddy-realm.json` (affirmed 2026-12-21)
- ALWAYS run the AGENTS.md verification gate before closing a construction unit (affirmed 2026-12-21)
- ALWAYS keep money in integer minor units and dates as local `YYYY-MM-DD` strings (affirmed 2026-12-21)
- ALWAYS mirror admin-API Keycloak changes into the realm JSON so fresh environments match (affirmed 2026-12-21)

## Corrections

<!-- Project-specific corrections from human feedback. -->
<!-- Format: NEVER/ALWAYS [behavior] (learned [date]) -->
