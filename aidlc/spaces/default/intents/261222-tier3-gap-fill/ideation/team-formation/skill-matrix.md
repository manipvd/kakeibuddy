# Skill Matrix — KakeiBuddy Tier 3 Gap Fill

Required skills per proto-unit vs. confirmed coverage. [upstream:intent-backlog] [upstream:feasibility-assessment]

| Skill | U1 FX | U2 Inv | U3 Backup | U4 Importer | U5 Mobile | U6 Multi-profile | U7 AI | U8 Cloud |
|---|---|---|---|---|---|---|---|---|
| NestJS + Prisma | ● | ● | ○ | ● | | ○ | ● | |
| Next.js web UI | ● | ● | ● | ● | | ● | ● | ● |
| `packages/types` contracts | ● | ● | ● | ● | ○ | ● | ● | ○ |
| Expo SDK 58 (mobile) | | | | | ● | ● | | |
| Expo SQLite (apps/local) | | | | | | | | |
| LLM API integration | | | | | | | ●(opt) | |
| Data migration / ETL | | | | ● | | | | |
| Cryptography (real, for new backups) | | | ● | ○ | | | | |
| OAuth/provider APIs (Dropbox/GDrive) | | | | | | | | ● |

Legend: ● required · ○ partial/occasional · blank not needed.

## Gap analysis

- **No skill gaps.** Every required skill exists in the current codebase or is standard for the stack.
- **Watch item**: `apps/local` has mixed Expo versions (`expo` ~58.1.3, `expo-*` packages ~57.x) — run `npx expo install --fix` inside `apps/local` before U5/U6 mobile work. Same check for `apps/mobile` (its `expo-*` set was bumped to ~58.x already, but `expo-secure-store` stayed ~58.0.4 — verify).
- **Knowledge refresh needed at unit time**: Expo SDK 58 APIs (biometrics for app-lock in U6) — team rule: fetch versioned docs, never rely on memory.

## Remediation plan

None required. Per-unit reminder: verify Expo API names against SDK 58 docs before writing mobile code.

## Assumptions & Open Questions

- [assumption] The user can resolve the `apps/local` Expo version skew with `expo install --fix` when U5 begins; not a blocker for backend units U1–U4.
