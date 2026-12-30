# Progress

## 31 December 2026 · Phase 2 identity and database

**Implemented locally.** Phase 3 accounts and wallets awaits approval. See the [roadmap](ROADMAP.md) and [local setup](../README.md#local-setup).

### Delivered

- Email signup, confirmation, resend, sign-in, optional remember-device storage, password recovery and sign-out. The private shell requires a verified owner profile. Settings retains device appearance preferences.
- Local Supabase stack with Mailpit, one ordered PostgreSQL migration, five RLS-protected tables, four hidden system accounts per owner, a read-only profile view and a balanced append-only journal. No wallet controls, public posting command or real financial records.
- Generated database types, SQL tests, local environment scripts, visual checks and a [synthetic restore procedure](../supabase/README.md). CI now starts and stops a local stack and checks schema drift.

### Evidence

- Ubuntu 24.04 ARM64 ran the frozen install, SQL policy tests, type regeneration comparison, lint, TypeScript and production build. All 12 unit and 5 integration tests passed.
- macOS 13.2.1 passed the runtime guard, frozen install, formatting, lint, all 17 Vitest checks and the unconfigured production build. The dependency audit reported no known vulnerabilities at verification time.
- All 48 Playwright checks passed across Chromium, Firefox and WebKit. Nine reviewed Linux screenshots cover Home and sign-in. Authentication used real local email links with synthetic users. Checks include reload, failed refresh of an expired session, invalid callbacks, old password rejection after reset and two-user API isolation.
- Rebuilt the migration from an empty local stack. SQL rejected empty, unbalanced and cross-owner postings, late balanced pairs and edits. A balanced pair above JavaScript’s safe integer range retained exact values.
- Restored application schemas into an isolated database with synthetic Auth IDs. Two profiles, eight system accounts, one entry and two postings matched the source. Net sum was zero, absolute sum 30,000 centavos. All five RLS flags and the trigger owner matched. The authenticated subject saw one profile.
- A synthetic privileged key was rejected before bundling. The configured Linux build passed a check for secret-key and local database URL patterns.

### Boundaries and follow-up

- This macOS 13.2.1 workstation predates the native Supabase runtime requirement. Database and browser checks used a temporary Ubuntu VM. Use a supported local runtime to run the app. No persistent backend or credentials were installed on the Mac.
- Only local Mailpit delivery and application-schema recovery were exercised. Hosted Auth restoration, SMTP, a free project slot, backup ownership, hosted CI and physical device testing remain open. No remote project, migration, push or deployment was performed.
- Next, review Phase 3 before implementing wallet metadata, opening entries, idempotency, history and archiving.

## 30 December 2026 · Phase 1 foundation

**Implemented locally.** Historical Phase 1 results follow.

### Delivered

- Pinned Node 22.24.0 and pnpm 11.29.1, strict peers, one lockfile, a runtime guard and a read-only CI workflow.
- Vite SPA with strict TypeScript, mobile navigation, tablet rail, collapsible desktop sidebar, Home, appearance preferences, keyboard-accessible dialog and route recovery. PHP and Asia/Manila are displayed as defaults. No fake transactions or account totals.
- Light, dark and system modes. Shared tokens, original local vector artwork and shadcn-style controls over Radix. Theme persistence falls back to memory when storage is blocked.
- Repository instructions, setup guide, maintained design and architecture docs, deployment controls and financial contracts for review before later implementation.

### Evidence

| Check                          | Outcome                                                                                                                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frozen dependency installation | Passed on Apple silicon macOS 13.2.1 and a fresh ARM64 Ubuntu 24.04 VM. Both used the same pnpm-lock.yaml and runtime pins with strict peers and no build script exceptions.                           |
| Audit                          | pnpm reported no known vulnerabilities at verification time.                                                                                                                                           |
| Code quality                   | Prettier, ESLint with zero warnings and strict TypeScript passed.                                                                                                                                      |
| Vitest                         | 9 unit and 4 React integration checks passed, including system mode, storage failure, route changes and the dialog.                                                                                    |
| Production build               | Passed on both platforms. Main JavaScript approximately 129 KiB gzip, CSS approximately 5 KiB gzip.                                                                                                    |
| Browser checks                 | Ubuntu ran 33 passing Playwright tests across Chromium, Firefox and WebKit, including six reviewed Chromium screenshots in light and dark. Local installed Chrome also passed nine shell checks.       |
| Layout                         | Checked widths 320, 390, 820, 844 and 1440. Enlarged text initially overflowed in Settings. Container-based reflow fixed it. Restored the intended desktop layout and retained the reviewed baselines. |

### Boundaries and follow-up

- Hosted GitHub Actions remains unexecuted until a push or manual run on GitHub. Linux checks ran locally. Hosted x64 rendering may differ from ARM64 and requires reviewing any differences.
- Playwright's current macOS support starts at version 14. The system Chrome run here is supplementary. Physical iPhone, iPad, Android, native Safari, screen readers and mobile keyboards remain release checks.
- No remote changes, production credentials or private data. Pages settings are documented only. Supabase free slot availability, external email recovery and backup ownership remain unverified. Check these before hosting. Install local database tooling only in the approved Phase 2 scope.
- Select the pinned Node with `nvm use` in new shells. The workstation default was left unchanged. Plan the [runtime upgrade](DECISIONS.md) before Node 22 support ends.
