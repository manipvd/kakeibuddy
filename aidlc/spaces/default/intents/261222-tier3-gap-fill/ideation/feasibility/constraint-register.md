# Constraint Register — KakeiBuddy Tier 3 Gap Fill

Inputs: feasibility answers Q1–Q7 and project/team guardrails. [upstream:intent-statement]

## Technical constraints

| # | Constraint | Source | Impact |
|---|---|---|---|
| T1 | Contracts live in `packages/types` (zod); service DTOs `implements` them — schema changes are contract changes | [memory:project.md] | Every feature starts in types; drift fails typecheck |
| T2 | One Postgres database per service; never query another service's tables — use API or `/v1/internal/*` + `INTERNAL_SERVICE_KEY` | [memory:project.md] | Multi-profile touches organization-service; AI insights may need finance+budget data via internal endpoints |
| T3 | Money = integer minor units; dates = local `YYYY-MM-DD`; `apps/local` uses `localDate()` never `toISOString()` | [memory:project.md] | FX amounts/rates must respect minor-unit math; rates are not money — store as decimal strings or scaled integers, decide at contract design |
| T4 | PII fields encrypted at rest via `PiiService`; services need `PII_ENCRYPTION_KEY` in `.env` and must run with `--env-file-if-exists` | [memory:project.md] | LLM API keys, backup passwords, profile data all encrypted |
| T5 | Org-scoped authorization via `AccessService`; non-members get 404, not 403 | [memory:project.md] | Multi-profile/family sharing must preserve this |
| T6 | New dependencies ≥7 days old (`minimumReleaseAge`); Expo deps via `npx expo install` only | [memory:project.md] | Any LLM SDK, FX client, or crypto lib must be vetted for age |
| T7 | Expo SDK 57 — check versioned docs, never memory | [memory:project.md] | Mobile forms work inherits this |

## Organizational constraints

| # | Constraint | Source | Impact |
|---|---|---|---|
| O1 | Personal project; no budget, deadline, or team coordination | [Q7] | No compliance, no SLA, no multi-team sequencing |
| O2 | Local development only — Docker infra on alternate ports, no staging/prod | [memory:team.md] | No deployment pipeline work in this intent |
| O3 | Old app `E:\bw` is read-only reference; do not modify it | [desc] | Importer reads its backup format; no writes back |

## Regulatory constraints

None. Personal finance tool for a single user/household — no PCI, HIPAA, SOC2, GDPR-multi-tenant, or money-transmission surface. [Q4] [Q7]

## Derived constraints (from answers)

| # | Constraint | Source |
|---|---|---|
| D1 | AI layer: deterministic local rules ship regardless; LLM chat is optional and BYO-key only — platform never proxies user financial data to a paid LLM | [Q3] |
| D2 | FX: manual rate override is mandatory; auto-fetch is an enhancement, never a hard dependency | [Q2] |
| D3 | Investments: manual holdings entry is the baseline; no aggregator dependency | [Q5] |
| D4 | Mobile forms: core forms (transactions/accounts/budgets) first on `apps/mobile`; remaining entities phased within the intent | [Q6] |
| D5 | Multi-profile rides org/workspace tenancy — no parallel profile system | [Q4] |
| D6 | Old-app backup import is in scope (decode Caesar+base64 JSON, remap schema) | [Q1] |

## Assumptions & Open Questions

- [assumption] No hidden constraint exists around the old app's data — its backup format is fully readable (Caesar+base64 confirmed in `E:\bw/src/lib/encryption.ts`).
