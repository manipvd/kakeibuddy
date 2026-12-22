# Feasibility Assessment — KakeiBuddy Tier 3 Gap Fill

Inputs: approved intent-statement, competitive-analysis, market-trends, build-vs-buy, and feasibility answers Q1–Q7. [upstream:intent-statement] [upstream:competitive-analysis] [upstream:market-trends] [upstream:build-vs-buy]

## Verdict

**Feasible.** All six areas fit the existing architecture — pnpm monorepo, contract-first types in `@kbuddy/types`, one Postgres database per NestJS service, Keycloak OIDC, Expo apps. No area requires a new service, a new datastore, or a new auth mechanism. The dominant risk is scope volume (six features in one intent), which Units Generation must decompose into independently shippable slices.

## Per-area technical viability

| Area | Viability | Approach | Key risk |
|---|---|---|---|
| Cross-currency transfers + FX | High | Extend `finance.transactions` transfer type with `fromAmount`/`toAmount`/`fee`/`exchangeRate`/`rateSource`; new `exchange_rates` reference table or cached fetch from a free API (frankfurter.app / open.er-api); manual override always allowed [Q2] | Rate-source API terms/availability — mitigated by manual override path and caching |
| Investments / holdings | High | `investment` account type exists; add `Holdings`/`HoldingLot` entities to finance-service; portfolio = computed view over holdings × manual or fetched prices [Q5] | Price data source — deferred; manual prices keep it dependency-free |
| Backup / restore | Medium-High | Web export exists (settings JSON). Add workspace import endpoint + old-app backup importer: old format is versioned JSON, "encrypted" with Caesar+base64 (`E:\bw/src/lib/encryption.ts`) — decode is trivial, the cost is schema remapping [Q1] | Old schema breadth — mitigate by importing core entities first and reporting skipped entities |
| Multi-profile / family sharing | High | Project memory already decided household = organization, ledger = workspace. Extend organization-service memberships/roles + workspace-scoped profiles; app-lock on mobile via `apps/mobile` secure-store/biometrics [Q4] | Authorization correctness — org-scoped checks must keep returning 404 not 403 |
| AI insights layer | Medium | Deterministic insights in budget/finance services (spending anomalies, budget breaches, bill reminders — all computable locally). Optional BYO-key LLM chat as a thin proxy endpoint; user key PII-encrypted [Q3] | Privacy/cost — platform must never proxy transactions to a paid LLM; BYO-key keeps data boundary with the user |
| Mobile app forms | High | `apps/mobile` (Expo SDK 57) gets create/edit forms for transactions, accounts, budgets first; remaining entities follow [Q6]. `apps/local` already has full on-device forms | Expo API churn — team rule: check versioned docs per SDK, never memory |

## Integration points

- **Contracts**: all new fields/entities go through `packages/types` zod schemas first; service DTOs `implements` them (existing drift guard).
- **Data**: each service owns its DB; cross-service needs go through APIs or `/v1/internal/*` with `INTERNAL_SERVICE_KEY` (never gateway-proxied).
- **Auth**: unchanged — Keycloak OIDC; multi-profile rides existing org/workspace tenancy.
- **Old app**: read-only reference at `E:\bw`; its backup format is the only data-integration surface (importer).

## Constraints confirmed

- No budget, timeline, or organizational blockers — personal project, local dev only. [Q7]
- Verification gate per unit: `pnpm format:check && pnpm lint && pnpm turbo run build typecheck test`. [memory:project.md]
- Mandated stops: changes to `services/*/prisma/**`, `packages/types/**` contracts, auth/PII code need explicit approval at plan gates. [memory:project.md]

## Feasibility conclusion

Proceed to Scope Definition. Recommend the scope stage sequence the six areas as independent units ordered by dependency and risk: FX transfers → investments → backup/restore (+old-app importer) → mobile core forms → multi-profile → AI layer last (most optional, most design freedom).

## Assumptions & Open Questions

- [assumption] Free FX rate APIs (frankfurter.app, open.er-api) are usable for personal polling; terms verified at requirements if chosen.
- [assumption] Old-app backup schema can be mapped entity-by-entity; unmapped entities are skipped with a report rather than blocking import.
- Open question: whether `apps/local` also needs the new features (it does not sync; parity there is a separate decision deferred past this intent's core).
