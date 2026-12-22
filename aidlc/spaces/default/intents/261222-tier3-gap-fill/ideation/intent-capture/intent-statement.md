# Intent Statement — KakeiBuddy Tier 3 Gap Fill

## Problem Statement

KakeiBuddy (new app) is a feature-parity port of the old personal finance app at `E:\bw`. Tiers 1–2 of the old app's feature audit are already shipped — account/transaction/category/budget/goal/loan/recurring field parity, six transaction types, expense items, receipt uploads, trips, kakeibo setup + monthly reflection, bill split, payee suggestions, currency pickers, and settings. The remaining Tier 3 gaps exist only in the old app: cross-currency transfers with exchange rates, investments/holdings/portfolio, backup/restore, multi-profile/family sharing, the AI insights layer, and mobile app forms. [desc] [Q1]

The old app must be retired, and every feature the user relies on there needs a working equivalent in the new app — full parity is the goal, judged against the features actually used, not dead or broken old-app code. [Q2] [Q5]

## Target Customer

The user themselves — a single user migrating their own finances off the old app. No external customers or household members are confirmed users today. [Q3]

## Success Metrics

- Every feature from the old-app audit checklist exists and works end-to-end on the new app. [Q4]
- The old app can be switched off without the user losing any capability they rely on. [Q4]

## Initiative Trigger

The old app needs to be retired; parity is the blocker. The port has proceeded tier by tier (fields → transaction features → trips/kakeibo/bill-split → this final tier). [Q2] [Q5]

## Initial Scope Signal

- Workflow-selected scope: `feature` (full lifecycle). [scope]
- User-confirmed product boundary: [Q1] [Q7]
  - In scope — all six remaining areas, nothing excluded: cross-currency transfers + exchange rates; investments/holdings/portfolio; backup and restore; multi-profile/family sharing; AI insights/chat/alerts; mobile app forms (transactions, accounts, budgets create/edit UI on `apps/mobile`). [Q1] [Q7]
  - Sequencing and per-feature depth are prioritization decisions later in the workflow, not exclusions. [Q7]

## Assumptions & Open Questions

- [assumption] Feature parity is judged against the old app's actively used feature set; dead or broken old-app code is not ported.
- [assumption] The six remaining feature areas may be delivered across multiple intents if the workflow splits them; this intent covers the full remaining set.
- [assumption] The user is the sole customer and decision-maker; there are no external users or compliance obligations.
