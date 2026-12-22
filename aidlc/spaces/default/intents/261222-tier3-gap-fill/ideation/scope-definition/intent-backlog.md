# Intent Backlog — KakeiBuddy Tier 3 Gap Fill

Proto-units derived from the scope document, ordered per Q2 (risk/dependency-first). RICE scores are relative (Reach=1 user, Impact 1–3, Confidence %, Effort in rough person-days). [upstream:intent-statement] [upstream:scope-document]

| Order | Proto-unit | MoSCoW | RICE (R/I/C/E → score) | Depends on |
|---|---|---|---|---|
| U1 | FX cross-currency transfers + exchange rates | Must | 1×3×80%/3d ≈ 0.8 | — |
| U2 | Investments / holdings / portfolio | Must | 1×3×80%/4d ≈ 0.6 | — |
| U3 | Backup & restore — new workspace format (export exists; add import) | Must | 1×3×90%/3d ≈ 0.9 | — |
| U4 | Old-app backup importer (Caesar+base64 decode → schema remap) | Must | 1×3×70%/5d ≈ 0.4 | U3 |
| U5 | Mobile core forms on `apps/mobile` (transactions, accounts, budgets; phased remainder) | Should | 1×2×70%/5d ≈ 0.3 | — |
| U6 | Multi-profile / family sharing (org/workspace roles + app lock) | Should | 1×2×60%/6d ≈ 0.2 | — |
| U7 | AI insights layer (local rules + optional BYO-key LLM chat) | Could | 1×2×50%/8d ≈ 0.1 | U1–U3 data stable |
| U8 | Cloud backup parity (Dropbox/GDrive) | Could | 1×1×50%/4d ≈ 0.1 | U3 |

Notes:

- RICE Reach is uniformly 1 (single user) — ranking is driven by Impact×Confidence/Effort; treat scores as ordering hints, not precision.
- U4's lower confidence reflects unknown old-schema breadth (RAID R2); a real backup file is needed early (dependency D5).
- U7 is intentionally last: most optional, benefits from stable data features, and its LLM portion is explicitly optional.
- Each proto-unit maps to one or more construction Units at Units Generation; units may split further (e.g. U4 importer per entity group).

## Assumptions & Open Questions

- [assumption] Effort estimates are order-of-magnitude for sequencing only; real sizing happens at units-generation/delivery-planning.
