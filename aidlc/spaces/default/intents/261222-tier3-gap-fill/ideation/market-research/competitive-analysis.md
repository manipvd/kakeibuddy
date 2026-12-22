# Competitive Analysis — KakeiBuddy Tier 3 Gap Fill

Input: the approved intent (`ideation/intent-capture/intent-statement.md`). KakeiBuddy is a personal finance app being ported to feature parity with the user's own old app at `E:\bw`; the six remaining areas are cross-currency transfers + FX, investments/holdings, backup/restore, multi-profile/family sharing, an AI insights layer, and mobile app forms. [Q1] [upstream:intent-statement]

This is not a commercial competitive analysis: the audience is the user alone (possibly household members later), and the bar is parity with the old app, not beating category apps. Category apps are used only to sanity-check which features users of this category expect. [Q3] [Q4] [upstream:intent-statement]

## Reference points

| Reference | Role | Relevance |
|---|---|---|
| Old app (`E:\bw`) | Baseline / spec | Defines exactly what "parity" means for each of the six areas; port behavior, not bugs |
| YNAB | Category benchmark | Budgeting-first; no investments, no multi-currency depth, no AI layer — confirms budget/kakeibo parity already exceeds it |
| Monarch Money | Category benchmark | Investments/holdings, household sharing, AI-style insights — the closest analog for three of the six areas |
| Copilot Money | Category benchmark | AI insights layer, investments, slick mobile — the aspirational reference for the AI layer |
| Lunch Money | Category benchmark | Multi-currency + crypto/investing support, household sharing — relevant to FX and investments |

## Feature expectations by area (category view)

Ratings: Expected (table stakes in category) / Nice / Absent in category.

| Capability | KakeiBuddy today | Category expectation | Source |
|---|---|---|---|
| Cross-currency transfers + FX rates | Absent | Expected (Lunch Money, Monarch handle multi-currency; most others weak) | [Q1] market knowledge |
| Investments / holdings / portfolio | Absent | Expected among premium apps (Monarch, Copilot, Lunch Money); absent in YNAB | [Q1] market knowledge |
| Backup / restore / export | Partial (JSON export added in settings; no restore) | Expected as export at minimum; full backup is rare even in category (vendor-hosted data) | [Q1] market knowledge |
| Multi-profile / family sharing | Partial (org/workspace tenancy exists; no profiles/app-lock) | Expected at premium tier (Monarch, Copilot household sharing) | [Q1] market knowledge |
| AI insights / alerts / chat | Absent | Expected in 2026 premium apps (Copilot, Monarch "AI" features) | [Q1] market knowledge |
| Mobile app forms | Partial (`apps/mobile` read-only + capture; `apps/local` full on-device) | Expected — every category app is mobile-first | [Q1] market knowledge |

## Unique features worth noting (from category apps)

| Product | Feature | What KakeiBuddy could learn |
|---|---|---|
| Copilot Money | Conversational AI over transactions ("how much did I spend on food?") | The AI layer's highest-value shape is natural-language queries over the ledger, not generic chat |
| Monarch Money | Household sharing with per-member views and shared budgets | Multi-profile should map onto the existing org/workspace tenancy rather than a parallel system |
| Lunch Money | Automatic multi-currency normalization with manual override | FX feature should keep a user-entered rate override path — parity with the old app's rate-source field |
| Monarch/Copilot | Investments sync via aggregators | KakeiBuddy has no aggregator; holdings will be manual entry — set expectations accordingly, don't fake sync |

## Positioning

- **Parity is the product.** The old app already implemented all six areas in some form; the work is porting proven behavior into the new architecture, not inventing. Category benchmarking only informs *how* each area should feel, never *whether* to build it. [Q3]
- **Backup/restore is the quiet gap.** Category apps outsource data safety to their cloud; a self-hostable app must do better — restore is arguably more valuable than export and cheaper than it looks. [Q2] deferred to feasibility.
- **AI layer is the only area with real build-vs-buy weight.** Everything else is deterministic CRUD + UI. [Q2]

## Sources

- User answers in `market-research-questions.md` (Q1–Q5) — primary source for all decisions above.
- Category feature knowledge is general market awareness, not freshly verified pricing/feature pages; treat specific claims as directional. Flagged as `[assumption]`-grade where load-bearing in later stages.

## Assumptions & Open Questions

- [assumption] Category-app feature descriptions reflect general market knowledge as of this writing, not a fresh audit of each product's current feature set.
- [assumption] The old app remains the authoritative spec for all six areas; category apps inform UX expectations only.
- Open question: whether the AI layer uses an external LLM API or local rules — deferred to feasibility (Q2 answer E).
