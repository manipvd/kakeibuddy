# RAID Log — KakeiBuddy Tier 3 Gap Fill

Inputs: feasibility answers Q1–Q7, market-research artifacts, project guardrails. [upstream:intent-statement] [upstream:build-vs-buy]

## Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | Scope volume: six feature areas in one intent could sprawl | High | High | Units Generation must decompose into independent, ordered units; each ships behind the verification gate |
| R2 | Old-app backup schema is broader than expected — importer becomes a project of its own | Medium | Medium | Import core entities first (accounts, transactions, categories, goals, budgets); report skipped entities; iterate |
| R3 | FX free API rate limits/terms unsuitable | Low | Low | Manual override is mandatory anyway; cache rates aggressively; swap source behind one client interface |
| R4 | BYO-key LLM chat UX is poor or key storage leaks | Medium | Medium | Encrypt key via `PiiService`; treat chat as optional enhancement; ship insights without it |
| R5 | Multi-profile authorization gaps expose cross-member data | Low | High | Reuse `AccessService` + existing 404-not-403 pattern; every new endpoint gets membership checks + service tests |
| R6 | Expo SDK churn breaks mobile forms mid-build | Medium | Low | Team rule already mandates versioned-docs checks; pin Expo SDK, use `expo install` |
| R7 | `apps/local` parity expectation grows mid-flight | Medium | Low | Explicitly deferred in feasibility; revisit only if user asks |

## Assumptions

| ID | Assumption | Validation point |
|---|---|---|
| A1 | Old-app backup JSON decodes with its Caesar+base64 scheme and contains all core entities | Requirements/contract design for importer — decode a real backup file |
| A2 | Free FX APIs (frankfurter.app, open.er-api) have usable terms for personal polling | Requirements stage if FX auto-fetch chosen |
| A3 | Household members are plausible future users of multi-profile | Already accepted at intent capture; no re-validation needed |
| A4 | User's real financial data volume is small (personal scale) — no performance engineering needed | NFR stage; personal app, local infra |

## Issues

| ID | Issue | Status |
|---|---|---|
| I1 | Old app's "encryption" is obfuscation (Caesar+base64), not real encryption — its backups are trivially readable by anyone holding the file | Noted; acceptable for personal data, but new app's own backups should use real encryption |
| I2 | `.cursor/` AI-DLC harness tree exists alongside `.claude/` — dual harness files may drift | Cosmetic; workflow runs correctly on `.claude` paths |

## Dependencies

| ID | Dependency | Needed by | Status |
|---|---|---|---|
| D1 | `packages/types` contract additions for all six areas | All units | Open — contract design stage |
| D2 | organization-service membership/role model for multi-profile | Multi-profile unit | Exists — verify role granularity at requirements |
| D3 | `PiiService` for LLM keys / backup passwords / profile secrets | AI + backup units | Exists |
| D4 | Expo SDK 57 docs for any new native module (biometrics for app-lock) | Mobile units | Open — check at unit start |
| D5 | Old-app backup sample file for importer development | Backup/restore unit | User must supply a real `E:\bw` backup export |

## Assumptions & Open Questions

- [assumption] A real old-app backup file can be produced by the user for importer testing (dependency D5).
- Open question: whether cloud backup (Dropbox/Google Drive parity with old app) is wanted — currently out of scope, local file only.
