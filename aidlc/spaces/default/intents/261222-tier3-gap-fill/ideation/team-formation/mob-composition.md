# Mob Composition — KakeiBuddy Tier 3 Gap Fill

How the AI-DLC agent roster maps onto the eight proto-units. Solo human + agent mob; sequential execution per Q4. [upstream:scope-document] [upstream:team-formation-questions]

## Mob roster (AI-DLC agents)

| Agent | Mob role | Engaged at |
|---|---|---|
| aidlc-product-agent | Product owner proxy — requirements, stories, acceptance criteria | Inception stages per unit |
| aidlc-architect-agent | Architect — domain/contract/NFR design, ADRs | Design stages per unit |
| aidlc-developer-agent | Builder — code generation | Construction per unit |
| aidlc-quality-agent | QA — test design, NFR validation | Construction per unit |
| aidlc-delivery-agent | Delivery lead — planning, unit orchestration | Planning + gates |
| aidlc-aws-platform-agent | Platform specialist | N/A — local dev only, no cloud infra |
| aidlc-compliance-agent | Compliance | N/A — no regulatory surface |
| aidlc-devsecops-agent | Security review | Units touching auth/PII/payments (U3, U4, U6, U7) |

## Per-unit composition

| Unit | Lead builder | Key reviewers | Notes |
|---|---|---|---|
| U1 FX transfers | developer-agent | architect (contract), quality (money math) | Integer minor units; rate as decimal — contract design decides |
| U2 Investments | developer-agent | architect, quality | New entities in finance-service |
| U3 Backup/restore | developer-agent | devsecops (export contains all PII), quality | Real encryption for new format — not Caesar |
| U4 Old-app importer | developer-agent | architect (schema map), quality | Needs a real `E:\bw` backup file (dependency D5) |
| U5 Mobile core forms | developer-agent | quality | Expo SDK 58 docs mandatory; `expo install --fix` first |
| U6 Multi-profile | developer-agent | devsecops (authorization!), architect | 404-not-403 pattern; AccessService reuse |
| U7 AI insights | developer-agent | devsecops (BYO-key storage), quality | Optional LLM path behind feature flag |
| U8 Cloud backup | developer-agent | devsecops (OAuth tokens) | Could-have — may not execute |

## Working agreement

- One unit at a time, in backlog order; each unit runs the full stage pipeline (or its unit-scoped subset) and passes the verification gate before the next starts. [Q4]
- The user approves every gate; agents never self-approve. [Q5]
- Walking skeleton (team.md): the first unit — U1 FX transfers — must land as a working end-to-end slice (contract → service → web UI → test) before U2 begins. [memory:team.md]

## Assumptions & Open Questions

- [assumption] Unit-major stage execution (units run their own construction cycles) matches how this workflow's Units Generation will decompose the backlog; confirmed at that stage.
