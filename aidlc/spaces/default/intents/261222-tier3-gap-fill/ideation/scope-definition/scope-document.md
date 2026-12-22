# Scope Document — KakeiBuddy Tier 3 Gap Fill

Inputs: intent-statement, feasibility-assessment, constraint-register, scope answers Q1–Q5. [upstream:intent-statement] [upstream:feasibility-assessment] [upstream:constraint-register]

## Scope boundary

**In scope (this intent):**

- Cross-currency transfers with exchange rates (auto-fetch + mandatory manual override)
- Investments / holdings / portfolio (manual entry baseline)
- Backup & restore — new-format workspace export/import on web
- Old-app (`E:\bw`) backup importer — decode Caesar+base64 JSON, remap schema
- Mobile core forms on `apps/mobile` — transactions, accounts, budgets first; remaining entities phased
- Multi-profile / family sharing — extends org/workspace tenancy
- AI insights layer — deterministic local insights/alerts + optional BYO-key LLM chat

**Out of scope:**

- Cloud backup parity (Dropbox/Google Drive) — Could-have, only if cheap after local backup lands [Q4]
- `apps/local` feature parity — deferred; it does not sync with the platform [upstream:feasibility-assessment]
- New features not present in the old app [upstream:intent-statement]
- Deployment/CI infrastructure — local dev only [upstream:constraint-register]

## MoSCoW prioritization

| Capability | Priority | Rationale |
|---|---|---|
| FX cross-currency transfers + rates | **Must** | Parity-critical; old app had it; unblocks multi-currency correctness [Q1][Q3] |
| Investments / holdings / portfolio | **Must** | Parity-critical data feature [Q1] |
| Backup/restore (new format) + old-app importer | **Must** | Required for the "switch off without losing anything" success criterion; importer is Must, web export/import ships first [Q1][Q3] |
| Mobile core forms | **Should** | Real parity gap but phased; web remains primary surface [Q1][Q6-feasibility] |
| Multi-profile / family sharing | **Should** | Extends existing tenancy; household members not yet confirmed users [Q1][Q4-intent] |
| AI insights layer | **Could** | Largest design freedom, most optional; local rules first, BYO-key LLM optional [Q1][Q3-feasibility] |
| Cloud backup (Dropbox/GDrive) | **Could** | Only if cheap after local backup [Q4] |

## Dependencies

```
FX transfers ──> (none)
Investments ──> (none)
Backup/restore (new format) ──> old-app importer
Mobile core forms ──> depends on API contracts for transactions/accounts/budgets (exist)
Multi-profile ──> organization-service membership/role model (exists; verify granularity)
AI insights ──> benefits from budgets/transactions data (exist); LLM chat optional
Cloud backup ──> local backup/restore (Could, may not be reached)
```

## Sequencing

Risk/dependency-first per Q2, matching the feasibility recommendation:

1. FX cross-currency transfers + exchange rates
2. Investments / holdings / portfolio
3. Backup & restore (new format) → old-app importer
4. Mobile core forms (`apps/mobile`)
5. Multi-profile / family sharing
6. AI insights layer (local rules; BYO-key LLM optional)
7. Cloud backup (Could — only if cheap)

## Value stream

User value lands per unit: after U1–U3 the user can switch off the old app's *data* features; after U4 their historical data migrates; U5–U6 extend reach to mobile and household; U7 adds the AI layer the old app had.

## Assumptions & Open Questions

- [assumption] "Must" units are expected to complete within this intent; Should/Could units may be deferred to follow-on intents without failing the intent's core success criterion (parity for data features + data preservation).
- Open question: whether Should units (mobile forms, multi-profile) are truly required for "old app can be switched off" — a mobile-only user would still need `apps/mobile` forms; flagged for requirements stage to test this edge.
