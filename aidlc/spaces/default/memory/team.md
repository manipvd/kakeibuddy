# Team-Level Rules

> This team's affirmed practices and corrections. Loaded after `org.md` as
> strict-additive guidance.
> Populated by the practices-discovery affirmation gate. Edit at the gate,
> not directly.

## Way of Working

We work on feature branches off `main`. There is no remote yet — work stays
local — and changes land on `main` by merge or direct commit once the
AGENTS.md verification gate
(`pnpm format:check && pnpm lint && pnpm turbo run build typecheck test`) is
green. We never push, force-push, or rewrite history without explicit
human approval.

- **Integration branch**: main
- **Changes reach main**: by local merge/commit after the verification gate

## Walking Skeleton

We affirm the walking skeleton: the first Unit of a feature scope is the
smallest working integrated slice — verified end to end before any later unit
starts. For backend features that means the endpoint plus its service test on
PGlite; for app features it means the screen wired to real local data, proven
in the running app rather than as a design-stage review.

## Testing Posture

We use test-after: we implement each applicable layer, then write and run that
layer's tests, matching the existing Vitest/PGlite suite. There is no separate
spec or BDD phase.

- **Methodology**: test-after
- **Methodology evidence**: existing tests are written alongside features;
  service tests run on PGlite against real migrations; no Gherkin scenarios or
  spec-first artifacts exist in the repo.
- **Ordering**: Implement each applicable layer, then write and run that
  layer's tests.
- **Objective gate**: `pnpm format:check && pnpm lint && pnpm turbo run
build typecheck test` before closing a unit.
- **Service tests** run on PGlite against the real migrations and need no
  Docker.
- **Iteration**: use the narrowest turbo filter
  (`pnpm turbo run test --filter=@kbuddy/<name>`); use
  `--concurrency=2` for broad runs on constrained machines.
- **End-to-end and live checks** require the local stack (Docker infra on the
  alternate ports — see AGENTS.md/README) and the Expo dev servers
  (`npx expo start` in `apps/mobile` or `apps/local`).

## Guard Policy

<!-- Affirmed by the team. Mode: strict, relaxed, or off. Strict here holds for every intent, whatever one person asks in chat; relaxed or off here applies to every intent whose policy came from its scope, unless project.md or the person sets another; changing this line changes it. A section under the retired Change Control heading, written by an earlier release, is still read. -->

Mode: strict

## Deployment

We deploy to local development only. There is no staging or production
pipeline yet.

- **Environment**: Docker infra (`infrastructure/docker-compose`: Postgres,
  Redis, RabbitMQ, Keycloak — on non-default ports because the StudioOS stack
  shares the machine) plus `pnpm dev`.
- **Ports**: web app on 3010, api-gateway on 4100, services on 4101–4105
  (identity, organization, finance, budget, capture); Expo apps via
  `npx expo start`.
- **Setup**: `pnpm setup:env && pnpm infra:up && pnpm db:migrate && pnpm dev`.
- **CI**: none yet — the local verification gate is the effective check.

## Code Style

Prettier and ESLint are the arbiters of formatting and linting; we defer to
their configs rather than adding parallel rules. Beyond the linters, we affirm
these conventions:

- Everything is ESM (`"type": "module"`); relative imports in Node packages
  use the `.js` suffix.
- TypeScript is pinned to 6.0.x.
- Errors go through `AppError` with shared `ERROR_CODES` from
  `@kbuddy/types` — never string literals.
- Backend services use `@kbuddy/service-kit` for auth, the error format,
  logging and events rather than re-implementing them.
- Each service owns its database; never query another service's tables.
- Components consume semantic design tokens, never palette hex values.
- Money is integer minor units; dates are local `YYYY-MM-DD`.
- Organization-scoped authorization goes through `AccessService`
  (organization-service); non-members get 404, not 403.
- Service-to-service calls use `INTERNAL_SERVICE_KEY` on `/v1/internal/*`,
  which the gateway never proxies.
- Web routes are screen folders under `src/app`; screen-specific sections live
  in that folder's `sections/`, reusable UI in `src/components/`.
- Expo deps in `apps/*` install via `npx expo install`, workspace packages via
  `pnpm add`; Expo APIs are checked against the SDK 57 docs, not memory.
- New dependencies must be at least 7 days old
  (`minimumReleaseAge` in `pnpm-workspace.yaml`).

## Forbidden

<!-- Team-specific forbidden patterns -->

## Mandated

<!-- Team-specific mandates -->

## Corrections

<!-- Self-learning loop appends here. -->
