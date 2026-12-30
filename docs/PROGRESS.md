# Progress

## 30 December 2026 · Phase 1 foundation

**Implemented locally.** The next phase is identity and database. It requires separate approval. The [roadmap](ROADMAP.md) defines acceptance and sequencing.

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
