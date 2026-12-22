# Scope Definition & Prioritization — Questions

## Sources

- [desc] Initial description: "Are we using AIDLC? Ensure we are using it and proceed further"
- [scope] Workflow-selected scope: `feature`.
- [upstream:intent-statement] Approved intent-statement (all six Tier 3 areas in scope).
- [upstream:feasibility-assessment] Approved feasibility assessment (verdict: feasible; suggested order FX → investments → backup/importer → mobile core forms → multi-profile → AI).
- [upstream:constraint-register] Approved constraint register (D1–D6 derived constraints).

## Q1. [Product owner] What is the MVP boundary for this intent?

All six areas are in scope at intent level. Which cut defines "done enough to call this intent complete"?

A. Everything is Must — the intent completes only when all six areas ship
B. Must = FX + investments + backup/restore (the data features); Should = mobile forms + multi-profile; Could = AI layer
C. Must = parity-critical items only (FX, investments, backup/importer); the rest are Should/Could and may trail
D. Let feasibility's suggested order define it — first units are Must, later ones Could
X. Other (please specify)

[Answer]: C. Must = parity-critical items only (FX, investments, backup/importer); mobile forms, multi-profile and AI layer are Should/Could and may trail
2026-12-22T05:40:00Z **Mode:** chat
## Q2. [Product owner] Sequencing preference?

A. Dependency/risk-first — follow feasibility's suggested order (FX → investments → backup/importer → mobile core → multi-profile → AI)
B. Value-first — whatever helps daily use soonest goes first
C. Let the backlog ranking (RICE/MoSCoW) decide
X. Other (please specify)

[Answer]: A. Dependency/risk-first — follow feasibility's suggested order (FX → investments → backup/importer → mobile core → multi-profile → AI)
2026-12-22T05:40:00Z **Mode:** chat
## Q3. [Product owner] Old-app backup importer — Must or Could?

Context: the success criterion says the old app can be switched off without losing anything. An importer is the only path that preserves existing data.

A. Must — without it the switch-off criterion fails
B. Should — build it, but web backup/restore ships first
C. Could — nice-to-have; user can re-enter data manually if needed
D. Out — drop the importer, keep only new-format export/import
X. Other (please specify)

[Answer]: A. Must — without it the switch-off criterion fails
2026-12-22T05:40:00Z **Mode:** chat
## Q4. [Product owner] Cloud backup parity (Dropbox/Google Drive)?

The old app backed up to Dropbox and Google Drive. New app currently has local JSON export only.

A. In scope — add cloud backup/restore as part of the backup area
B. Out of scope — local file export/import only for this intent
C. Could-have — only if cheap after local backup lands
X. Other (please specify)

[Answer]: C. Could-have — only if cheap after local backup lands
2026-12-22T05:40:00Z **Mode:** chat
## Q5. [Product owner] Any hard deadlines or ordering pressure?

A. No deadlines — sequence purely by value/risk
B. Old app retirement has a target date — describe in Other
C. Not applicable
X. Other (please specify)

[Answer]: A. No deadlines — sequence purely by value/risk
2026-12-22T05:40:00Z **Mode:** chat

## Consolidated Summary Confirmation

- MVP boundary: Must = FX transfers, investments, backup/restore + old-app importer; Should = mobile core forms, multi-profile; Could = AI layer, cloud backup [Q1][Q3][Q4]
- Sequencing: risk/dependency-first per feasibility — FX → investments → backup/importer → mobile core → multi-profile → AI → cloud backup [Q2]
- Old-app importer: Must — required for the switch-off success criterion [Q3]
- Cloud backup (Dropbox/GDrive): Could-have only if cheap after local backup [Q4]
- Deadlines: none [Q5]
- Backlog: 8 proto-units (U1–U8) in intent-backlog.md

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct