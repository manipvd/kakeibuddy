# Market Research & Competitive Analysis — Questions

## Sources

- [desc] Initial description: "Are we using AIDLC? Ensure we are using it and proceed further"
- [scope] Workflow-selected scope: `feature`.
- [upstream:intent-statement] Approved intent: `ideation/intent-capture/intent-statement.md` — full parity port of the old app at `E:\bw`; six remaining Tier 3 areas in scope.

## Q1. [Product owner] Which reference points should the comparison cover?

KakeiBuddy is a personal app being ported to parity with your own old app — there is no commercial competitor you are chasing. What should "competitive analysis" benchmark against?

A. The old app (E:\bw) as the baseline, plus well-known personal-finance apps (YNAB, Monarch, Copilot Money, Lunch Money) for feature expectations
B. The old app only — parity is the only bar; skip market benchmarking
C. Category apps only — treat the old app as already understood and benchmark the wider market
X. Other (please specify)

[Answer]: A. Old app (E:w) as baseline plus category apps (YNAB, Monarch, Copilot Money, Lunch Money) for feature expectations
2026-12-22T05:10:00Z **Mode:** chat
## Q2. [Product owner] For the remaining features, is anything worth buying instead of building?

A. FX/exchange rates: use a rates API or free source rather than hand-entered rates
B. AI insights layer: use an external LLM API rather than pure local rules
C. Backup: use a cloud provider rather than only local file export/import
D. Build everything in-house — no external services for any of these
E. Decide per-feature during requirements/feasibility
X. Other (please specify — can select several)

[Answer]: E. Decide per-feature during requirements/feasibility
2026-12-22T05:10:00Z **Mode:** chat
## Q3. [Product owner] What counts as table stakes vs. a differentiator here?

A. Table stakes = exact parity with the old app; anything beyond is bonus
B. Table stakes = what the category apps offer; the old app is the floor, not the ceiling
C. No distinction needed — just finish the port
X. Other (please specify)

[Answer]: A. Table stakes = exact parity with the old app; anything beyond is bonus
2026-12-22T05:10:00Z **Mode:** chat
## Q4. [Product owner] Who is the addressable audience?

A. Just me (single user) — possibly household members later via multi-profile
B. Household/family members sharing one workspace
C. Potentially open to other users if it becomes a product
D. Not defined
X. Other (please specify)

[Answer]: A. Just me (single user) — possibly household members later via multi-profile
2026-12-22T05:10:00Z **Mode:** chat
## Q5. [Product owner] Is there any monetization or distribution plan?

A. No — personal tool, never distributed
B. Maybe later — keep the architecture open but build for personal use now
C. Yes — planning to release it
D. Not decided
X. Other (please specify)

[Answer]: B. Maybe later — keep the architecture open but build for personal use now
2026-12-22T05:10:00Z **Mode:** chat

## Consolidated Summary Confirmation

- Benchmark: old app as baseline plus category apps (YNAB, Monarch, Copilot, Lunch Money) for expectations [Q1]
- Buy vs build: decided per-feature at feasibility; AI layer recommended as local rules + optional user-keyed LLM [Q2]
- Table stakes: parity with the old app; category apps inform UX only [Q3]
- Audience: single user, possibly household later [Q4]
- Distribution: personal tool; architecture stays open, nothing gated [Q5]

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct