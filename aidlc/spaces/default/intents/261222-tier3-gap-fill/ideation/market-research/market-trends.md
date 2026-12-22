# Market Trends — KakeiBuddy Tier 3 Gap Fill

Input: the approved intent (`ideation/intent-capture/intent-statement.md`). [upstream:intent-statement]

For a single-user personal app, "market trends" reduce to three practical signals: what the old app already bet on, what the category is converging on, and what the new stack makes cheap or expensive. [Q1] [Q3]

## Trends that matter

| Trend | Evidence | Implication for this intent |
|---|---|---|
| AI-over-transactions is now table stakes in premium finance apps | Copilot Money and Monarch both market AI insights/alerts in 2026 | The AI layer is the one area where "parity with old app" may undershoot user expectation; scope it as insights + alerts first, chat second [Q1] |
| Household/shared finance is a paid-tier feature everywhere | Monarch, Copilot, Lunch Money all gate sharing | Multi-profile/family sharing is the second-biggest feature after AI; the org/workspace tenancy already built gives KakeiBuddy a structural advantage — sharing is a permissioning problem, not a rebuild [Q4] |
| Self-hosted / local-first finance is a real (if niche) movement | Actual Budget, Firefly III, Lunch Money's local options; Firefly III's investment/portfolio depth | Backup/restore + on-device `apps/local` put KakeiBuddy in this movement; export/import quality is a differentiator, not a chore [Q5] |
| Manual investment tracking beats aggregator dependence for privacy | Category apps' sync breaks constantly; manual entry is the fallback everyone needs anyway | Investments/holdings should be manual-entry-first with optional import — matches old-app behavior and avoids a brittle aggregator dependency [Q1] |
| Exchange-rate automation is expected but override must remain | Lunch Money auto-normalizes with manual override | FX feature: auto-rate fetch with user override and stored rate source, exactly as the old app modeled it [Q1] |

## Trends that do NOT apply

- **Regulatory/compliance drivers** — none; personal tool, no financial-advice or money-transmission surface. [Q4] [Q5]
- **Market sizing / TAM** — addressable audience is the user (and possibly household); no sizing exercise is meaningful. [Q4]
- **Pricing/packaging trends** — no monetization planned; architecture stays open but nothing is gated. [Q5]

## Watch items for later stages

- LLM API cost/latency/privacy for the AI layer — feasibility stage must price a per-user monthly cost or rule it out. [Q2]
- FX rate source licensing/terms — feasibility must pick a source whose terms allow this use. [Q2]
- Expo SDK churn — `apps/mobile` AGENTS.md already mandates checking versioned docs per SDK release; mobile-forms work inherits that cost. [Q1]

## Assumptions & Open Questions

- [assumption] Category-app AI features are real product capabilities as of this writing, not marketing-only.
- Open question: none blocking; build-vs-buy details live in `build-vs-buy.md`.
