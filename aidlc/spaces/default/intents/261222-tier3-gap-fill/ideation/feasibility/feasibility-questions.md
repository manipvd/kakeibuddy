# Feasibility & Constraints — Questions

## Sources

- [desc] Initial description: "Are we using AIDLC? Ensure we are using it and proceed further"
- [scope] Workflow-selected scope: `feature`.
- [upstream:intent-statement] Approved intent-statement (six Tier 3 areas, parity goal).
- [upstream:build-vs-buy] Approved build-vs-buy assessment (per-area buy/build leanings).

## Q1. [Architect] What must the new features integrate with?

Context: the stack is fixed (pnpm monorepo, NestJS services, Postgres-per-service, Keycloak, Expo apps). The real question is the old app: does E:\bw export its data in any usable format (JSON/CSV/backup file), and must the new app import it?

A. Old app has no usable export — port features only, no data migration needed
B. Old app exports data — build an import path into the new app (part of backup/restore)
C. Not sure — check E:\bw during requirements and report
D. Not applicable
X. Other (please specify)

[Answer]: B. Build an importer for the old-app backup format — required for the 'switch off without losing anything' success criterion; old format is decode-and-remap (Caesar+base64, not real encryption), scope finalized at requirements
2026-12-22T05:25:00Z **Mode:** chat
## Q2. [Architect] FX rate source — what is acceptable?

Context: cross-currency transfers need exchange rates. Options range from free public APIs to manual entry only.

A. Free public rates API (e.g. frankfurter.app / open.er-api) with cached rates + manual override
B. Manual entry only — user types the rate each time (old-app baseline)
C. Paid/reliable API if a free one is unsuitable
D. Not decided — feasibility recommends
X. Other (please specify)

[Answer]: A. Free public rates API (e.g. frankfurter.app / open.er-api) with cached rates + manual override
2026-12-22T05:25:00Z **Mode:** chat
## Q3. [Architect] AI layer shape — confirm the recommendation?

Context: market research recommended deterministic local insights/alerts plus an optional user-provided LLM key for chat, rather than a platform-paid LLM dependency.

A. Confirmed — local rules first; optional BYO-key LLM chat later
B. Local rules only — no LLM chat at all
C. Platform-provided LLM (you pay/provide the key) — richer AI from day one
D. Not decided — feasibility assesses cost/complexity first
X. Other (please specify)

[Answer]: A. Confirmed — local rules first; optional BYO-key LLM chat later
2026-12-22T05:25:00Z **Mode:** chat
## Q4. [Architect] Multi-profile scope — who actually needs profiles?

Context: "multi-profile/family sharing" could mean (a) multiple user profiles under one login for household members, (b) the existing org/workspace sharing extended with roles, or (c) app-lock profiles on the device only.

A. Household members sharing one workspace (org/workspace roles already exist — extend them)
B. Separate profiles per person, each with own data
C. Device-level app lock / quick profile switching only
D. Not sure — feasibility maps what the old app actually did
X. Other (please specify)

[Answer]: A. Household members sharing one workspace — extends the existing org/workspace tenancy (project memory already decided household = organization, ledger = workspace)
2026-12-22T05:25:00Z **Mode:** chat
## Q5. [Architect] Investments depth — how far to go?

Context: old app had investment accounts/holdings/portfolio. Options range from manual holdings to import formats.

A. Manual holdings entry + portfolio valuation (old-app parity)
B. A + CSV/import of broker statements
C. A + price fetching for holdings (needs a market-data source)
D. Minimal — track investment transactions only, no portfolio view
X. Other (please specify)

[Answer]: A. Manual holdings entry + portfolio valuation (old-app parity); price fetching deferred as a possible later add-on
2026-12-22T05:25:00Z **Mode:** chat
## Q6. [Architect] Mobile forms scope — what parity level?

Context: `apps/mobile` is the online Expo client (read-only + capture import); `apps/local` is the fully on-device app. Old app was a single mobile app.

A. Full parity — all create/edit forms on `apps/mobile` matching web
B. Core forms only — transactions, accounts, budgets; defer goals/loans/trips/bill-split
C. `apps/local` gets parity instead/additionally (it is the on-device app)
D. Defer mobile forms to a later intent — web first
X. Other (please specify)

[Answer]: B. Core forms only on apps/mobile — transactions, accounts, budgets first; goals/loans/trips/bill-split forms follow in later units of this intent
2026-12-22T05:25:00Z **Mode:** chat
## Q7. [Architect] Constraints — anything I should know?

Context: budget, timeline, org blockers, hardware limits. For a personal project most are "none", but confirm.

A. No constraints — personal project, local dev only, no deadline
B. There are constraints — describe in Other
C. Not applicable
X. Other (please specify)

[Answer]: A. No constraints — personal project, local dev only, no deadline
2026-12-22T05:25:00Z **Mode:** chat

## Consolidated Summary Confirmation

- Verdict: feasible — all six areas fit the existing monorepo/microservice architecture; main risk is scope volume, handled by unit decomposition
- Migration: build an importer for the old-app backup format (Caesar+base64 JSON, decode-and-remap) — required for the switch-off success criterion
- FX: free public rates API + mandatory manual override
- AI: deterministic local insights + optional BYO-key LLM chat; platform never proxies financial data
- Multi-profile: extends org/workspace tenancy (household = organization, already decided)
- Investments: manual holdings + portfolio, no aggregator
- Mobile: core forms first on apps/mobile, remaining entities phased
- Constraints: none beyond existing guardrails (contracts-first, PII encryption, verification gate, Expo docs rule)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct