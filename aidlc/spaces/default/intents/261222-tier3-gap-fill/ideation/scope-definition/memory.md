<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations

- 2026-12-22T05:40:00Z — User's "Proceed" treated as delegation; chose recommended MoSCoW cut (parity-critical Must, rest Should/Could), feasibility ordering, importer=Must, cloud backup=Could, no deadlines.

## Deviations

- None.

## Tradeoffs

- 2026-12-22T05:40:00Z — Put the old-app importer at Must because the intent's success criterion ("switch off without losing anything") fails without data preservation; accepted the schema-remap risk (RAID R2) with a real backup file as an early dependency.

## Open questions

- 2026-12-22T05:40:00Z — Whether Should units are strictly required for "switch off" if the user's daily driver is mobile — requirements stage should test this edge.
