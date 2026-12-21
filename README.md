# KakeiBuddy

Personal finance built around the Kakeibo method: accounts, transactions, budgets,
goals, recurring rules and spending insights — as an online platform (web + mobile)
with a fully local companion app (`apps/local`, on-device SQLite, no backend).

This repository is a pnpm + Turbo monorepo modelled on the StudioOS architecture:
independent NestJS services each owning its own database, shared contracts in
`packages/types`, a single API gateway, and Keycloak (OIDC) for identity.

The project uses [AI-DLC](https://awslabs.github.io/aidlc-workflows/) for
structured development (Claude Code harness): describe what to build and `/aidlc`
walks it from intent to shipped code with approval gates. Project rules live in
`aidlc/spaces/default/memory/`; run `aidlc doctor` to validate the setup.

## Layout

| Path                            | What it is                                                               |
| ------------------------------- | ------------------------------------------------------------------------ |
| `apps/web`                      | Next.js app — the primary online client (port 3010)                      |
| `apps/mobile`                   | Expo app — online client, Keycloak PKCE sign-in (`npx expo start`)       |
| `apps/local`                    | Expo app — fully on-device ledger, SQLite, no backend (`npx expo start`) |
| `services/api-gateway`          | Single entry point: token verification, rate limiting, routing (4100)    |
| `services/identity-service`     | User profiles and sessions on top of Keycloak (4101)                     |
| `services/organization-service` | Households (organizations), ledgers (workspaces), members (4102)         |
| `services/finance-service`      | Accounts, categories, transactions, transfers, balances (4103)           |
| `services/budget-service`       | Kakeibo pillars, budgets, goals, recurring rules, loans (4104)           |
| `services/capture-service`      | SMS/receipt capture pipeline → transaction drafts (4105)                 |
| `packages/types`                | API contracts, zod schemas, error codes, domain events                   |
| `packages/service-kit`          | Shared NestJS auth guard, error format, logging, events, bootstrap       |
| `packages/auth`                 | Access-token verification and the household permission model             |
| `packages/api-client`           | Typed client for the gateway (web and mobile)                            |
| `packages/config`, `utilities`  | Environment validation; errors, pagination, correlation IDs              |
| `packages/design-tokens`        | Shared visual foundations and per-product accents                        |
| `packages/ui-web`, `ui-mobile`  | Shared React and React Native primitives                                 |
| `infrastructure/`               | Docker Compose for Postgres, Redis, RabbitMQ and Keycloak                |

A _household_ is an organization; a _ledger_ is a workspace inside it — this is how
family/shared budgeting maps onto the platform tenancy model.

## Prerequisites

- Node.js 24+
- pnpm via Corepack (`corepack enable`; the version is pinned in `package.json`)
- Docker

## Getting started

```sh
pnpm install
pnpm setup:env      # copies each .env.example to .env (local-only credentials)
pnpm infra:up       # Postgres, Redis, RabbitMQ, Keycloak (realm "kbuddy" is imported)
pnpm db:migrate     # applies each service's migrations to its own database
pnpm dev            # gateway, services and apps in watch mode
```

| Service             | URL                                        |
| ------------------- | ------------------------------------------ |
| Web app             | <http://localhost:3010>                    |
| API gateway         | <http://localhost:4100> (`/api/v1/...`)    |
| Keycloak admin      | <http://localhost:8180> (admin / admin)    |
| RabbitMQ management | <http://localhost:15673> (kbuddy / kbuddy) |

> Ports: the compose file honours `POSTGRES_PORT`, `REDIS_PORT`, `RABBITMQ_PORT`,
> `RABBITMQ_MANAGEMENT_PORT` and `KEYCLOAK_PORT`. When the StudioOS stack is also
> running, kbuddy uses 5433 / 6380 / 5673 / 15673 / 8180 for infrastructure and
> 4100–4105 for services (StudioOS owns 4000–4007) — keep the service `.env`
> files in sync with whichever ports you started.

## Everyday commands

```sh
pnpm build          # build everything
pnpm typecheck
pnpm lint
pnpm test           # unit and API tests; no Docker needed (PGlite)
pnpm format
pnpm turbo run test --filter=@kbuddy/<name>   # one project
```

See `docs/decisions/` for the reasoning behind the main choices.
