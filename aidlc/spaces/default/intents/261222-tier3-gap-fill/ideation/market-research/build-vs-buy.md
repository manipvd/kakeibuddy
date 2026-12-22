# Build vs Buy — KakeiBuddy Tier 3 Gap Fill

Input: the approved intent (`ideation/intent-capture/intent-statement.md`). The user deferred per-feature buy/build decisions to requirements/feasibility (Q2 answer E); this document frames the calculus so those stages decide quickly. [upstream:intent-statement] [Q2]

## Decision framing

| Feature area | Buy option | Build option | Leaning |
|---|---|---|---|
| FX / exchange rates | Rates API (e.g. exchangerate.host, open.er-api, frankfurter.app) | Hand-entered rates only (old-app baseline) | **Buy-lite**: fetch a free/reference rate, always allow manual override + stored source — matches old app's `rateSource` field [Q1] |
| Investments / holdings | Brokerage aggregator APIs (Plaid, SnapTrade) | Manual holdings entry + portfolio math | **Build**: no aggregator credentials, privacy, and old app was manual anyway; aggregator is a possible later add-on, not a dependency [Q1] |
| Backup / restore | Cloud storage (S3, etc.) | Local JSON export (exists) + import/restore | **Build**: export exists; restore is the missing half and needs no vendor. Cloud sync is a separate future decision [Q5] |
| Multi-profile / family | None sensible | Extend org/workspace tenancy with profiles + app lock | **Build**: tenancy, AccessService, and workspace scoping already exist — this is authorization work, not a new system [Q4] |
| AI insights layer | External LLM API (Anthropic/OpenAI/etc.) | Local rule-based insights/alerts | **Hybrid, decide at feasibility**: rule-based insights ship regardless; LLM chat is the only true buy candidate and carries cost/privacy questions [Q2] |
| Mobile app forms | None | Build forms in `apps/mobile` (Expo) | **Build**: no alternative; `apps/local` already proves the on-device pattern [Q1] |

## Scoring the real decision: the AI layer

| Factor | External LLM API | Local rules |
|---|---|---|
| Time to market | Fast for chat-quality answers | Slower to reach "smart" feel |
| Recurring cost | Per-token; small for one user but nonzero forever | Zero marginal cost |
| Privacy | Transaction data leaves the device — conflicts with the app's encrypted-PII posture | Fully local |
| Offline | No | Yes |
| Dependency | Vendor API key management, rate limits, ToS | None |

**Recommendation to carry forward:** build deterministic insights/alerts locally (spending anomalies, budget breaches, bill reminders — all computable from existing data), and treat LLM chat as an optional, user-key-provided enhancement rather than a core dependency. This preserves the old app's offline/privacy posture and keeps the core feature shippable. Feasibility stage confirms or revises. [Q2] [upstream:intent-statement]

## What is NOT a buy decision

- **FX rates** — buy the *data* (free API), build the *feature* (transfer transaction, rate capture, override).
- **Investments** — build entirely; there is no sensible vendor for "my manual holdings."
- **Backup** — build; export format already exists, restore is new code, cloud sync is out of this intent's scope unless the user expands it.

## Assumptions & Open Questions

- [assumption] Free FX rate APIs have acceptable terms for personal-use polling; verify at feasibility.
- [assumption] "User-provided LLM key" is an acceptable UX for the optional AI-chat path; confirm at requirements if chosen.
- Open question: cloud backup/sync is explicitly undecided — current scope is local export + restore only. [Q5]
