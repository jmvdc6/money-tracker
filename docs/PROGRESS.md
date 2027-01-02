# Progress

## Phase 9 · Recurrence and bills

- Added bills, subscriptions and recurring expenses, income and transfers. Use one-time dates, custom intervals and selected weekdays. Home shows upcoming and overdue dates. Schedule details support payment matching, skip and reopen, one-off date changes, pause, resume and end.
- Calendar tests verified that month-end and leap-year dates keep the original anchor. Missed dates catch up in bounded batches on foreground, reconnect or an explicit refresh. Manual review is the default. Opt-in posting uses the ordinary Activity command. Switching back to manual review also stops automatic posting of older unpaid dates.
- SQL and API tests verified that retries and concurrent calls cannot duplicate a live payment, a matching transaction adds no ledger entry, a void returns the occurrence to review, and restoring a replaced payment is rejected. Existing wallet archive guards, signed balances, spending and cash totals, and anonymous and cross-owner denial were verified.
- The isolated build and synthetic restore preserved the original posted expense, Savings balance, budget results and the matched bill payment. The previous-schema upgrade preserved existing wallet, Activity, label, budget and Savings records.
- Reviewed [phone dark](../tests/e2e/visual.spec.ts-snapshots/bills-390-dark-chromium-linux.png), [tablet light](../tests/e2e/visual.spec.ts-snapshots/bills-820-light-chromium-linux.png) and [desktop dark](../tests/e2e/visual.spec.ts-snapshots/bills-1440-dark-chromium-linux.png). Checked the layout down to 320 px with the existing Stack tokens and controls.
- The frozen install, dependency audit, formatting, lint, type checking, 60 unit and integration tests, and both production build modes passed. The full Chromium, Firefox and WebKit run covered all 147 cases. One WebKit budget case passed on retry after the limit update exceeded its assertion deadline. That test now waits for the saved revision to load. All 18 focused Bills and Budgets browser cases passed on the final schema.
- The explicit-target dry run on the dedicated Money Tracker Free project lists only `20270102060000_bills.sql`. The frontend works with the current hosted schema while the Bills migration awaits approval. Phase 10 requires separate approval.

## Phase 8 · Savings

- Added goals with an optional target date and preferred asset wallet, progress on Home, and a contribution history with releases. Stack surfaces, the dock and the Home wallet shuffle are preserved.
- Local database checks verified that earmarks and releases leave balances intact. Moving funds produces one balanced transfer and one reservation. Income, expenses, assets and cash reconcile with the journal. Concurrent reservations cannot claim the same cash. Spending can leave a visible wallet shortfall, and financially significant edits to a linked transfer require a full release first.
- The clean rebuild, generated type comparison, previous-schema upgrade and synthetic backup restore passed. The upgrade retained existing balances, Activity, postings, classifications and budget results. Anonymous and cross-owner API access failed as expected.
- Reviewed [phone dark](../tests/e2e/visual.spec.ts-snapshots/savings-390-dark-chromium-linux.png), [tablet light](../tests/e2e/visual.spec.ts-snapshots/savings-820-light-chromium-linux.png) and [desktop dark](../tests/e2e/visual.spec.ts-snapshots/savings-1440-dark-chromium-linux.png) along with the additional theme captures. Savings layouts were checked down to 320 px.
- The pinned frozen install, dependency audit, formatting, lint, type checks, 56 unit and integration tests, and the local and release builds passed. The browser suite covered all 137 cases in Chromium, Firefox and WebKit. One Firefox Accounts case hit the login deadline in the parallel run and passed in isolation.
- Applied only the approved `20270102050000_savings.sql` on 2 January 2027 to the dedicated `money-tracker-dev` Free project. Before migration, a fresh encrypted archive of the application schemas, Auth and migration history restored to memory-backed PostgreSQL with network access disabled. All 23 financial and identity fingerprints matched the restore and the hosted database immediately before and after migration, including wallet balances, journal records, Activity and budgets. The archive is stored on the trusted device, with its passphrase in Keychain.
- Read-only hosted checks confirmed eight approved migration versions, three private Savings tables, seven owner policies on those tables, four authenticated RPCs, both protection triggers and zero direct financial write grants for the Savings role. Owner-scoped Savings and Home results reconciled with the ledger. An unrelated identity received no owner data and the public API denied anonymous Savings access. The Savings tables were empty after migration. The earlier identity, wallet, classification, Activity, overview and budget audits also passed.
- The fresh local rebuild, SQL regression, generated types, production build and all 27 targeted browser cases passed in Chromium, Firefox and WebKit. Synthetic tests covered earmarks, releases, single-posting transfers, progress, shortfalls, concurrent reservations, privacy and existing wallet animations.
- The [live Pages app](https://money-tracker-euy.pages.dev) served the Savings bundle, protected routes reached sign-in on phone and desktop, the Auth callback retained its no-store header and the frontend pointed to the dedicated backend.

## Home wallet shuffle

- The front wallet tucks behind the deck as the next wallet and the rear layers advance. Previous reverses the handoff and shifts the rear layers deeper. The selection pill slides between dots and rapid input queues the latest wallet while a shuffle finishes.
- Horizontal touch swipes change wallets. Vertical scrolling, taps, keyboard controls, account links and amount masking remain available. The deck reserves space for its tallest wallet and reduced motion switches immediately.
- The 127-case browser regression passed before the rear-layer refinement. After that refinement, all 21 focused Chromium, Firefox and WebKit checks passed, including Home snapshots. Native touch emulation, formatting, lint, type checking, 53 unit and integration tests, and the production build passed.

## Phase 7 · Budgets

- Monthly and custom periods support category limits, in-app warnings, exact contributing lines and Home progress. Category scopes are snapshotted per period. Limit changes retain prior revisions, and **Add next period** carries a limit forward.
- The isolated rebuild, ledger and ownership checks, generated-type comparison, upgrade and synthetic recovery passed. The upgrade preserved the recorded identities, wallet balances, labels, postings and overview results. The Phase 7 role has zero write grants over financial records.
- The frozen install, dependency audit, formatting, lint, TypeScript, 53 unit and integration tests, and both production build modes passed. The full 121-case browser regression passed across Chromium, Firefox and WebKit. All ten targeted cases passed again after extending custom-date validation to cover multi-year periods.
- The first GitHub run passed 120 cases. Firefox reached the five-second assertion deadline while loading the selected overview month. The shared browser fixture now gives that asynchronous ledger report the same 15-second window as the overview startup. The affected test passed four consecutive runs with two Firefox workers.
- The hosted dry run on `money-tracker-dev` identified only `20270102000100_budgets.sql`. The owner approved it and it was applied on 2 January 2027.
- Before migration, an encrypted backup covering application data, Auth and migration history was restored to network-disabled PostgreSQL in memory. All 19 financial and identity fingerprints matched. The owner authorized private on-device backup storage after iCloud reached its storage limit. The same fingerprints matched immediately before and after migration.
- Read-only hosted checks confirmed the seven approved migration versions, valid journal entries and reversals, matching wallet balances and transaction history, four private budget tables, eight owner policies, three guarded API functions and zero financial write grants for the budget role. Posted expenses matched the budget projection by owner and category. The live Pages route required sign-in, the Auth callback retained its no-store header, and the API rejected anonymous budget reads. Budget write and overlap tests used the disposable stack.
- Reviewed the [phone dark](../tests/e2e/visual.spec.ts-snapshots/budget-390-dark-chromium-linux.png), [tablet light](../tests/e2e/visual.spec.ts-snapshots/budget-820-light-chromium-linux.png) and [desktop light](../tests/e2e/visual.spec.ts-snapshots/budget-1440-light-chromium-linux.png) budget captures.

## Phase 6.2 · MVP release

- The owner approved the Phase 6.1 Stack design and authorized the MVP release on Cloudflare Pages. Phase 7 retains its separate approval.
- The release build uses the pinned runtime and frozen dependency installation. It requires the dedicated Money Tracker URL, a publishable key and the canonical Pages origin. The simulated Pages smoke test passed for security headers, protected deep links, invalid callbacks, origin binding and exclusion of an unrelated environment variable.
- Read-only identity, wallet, classification, activity and overview audits passed on `money-tracker-dev`. Email registration and confirmation are enabled and anonymous sign-ins are disabled. Local database integrity, generated type checks and the high-severity dependency audit passed.
- Cloudflare Pages published [Money Tracker](https://money-tracker-euy.pages.dev) from commit `421b669`. The live checks passed for SPA deep links, security headers, callback cache controls, sign-in and registration screens, and the intended Supabase target. Browser checks at 390, 820 and 1440 pixels found no horizontal overflow. The owner chose to retain automatic deployments from `main`.
- Supabase verified the production Site URL and exact `/auth/callback` redirect, the retained loopback callback and all six migration versions. The owner confirmed hosted registration email, sign-in and session persistence after reload. Public email delivery to addresses outside the Supabase team has yet to be verified. Financial verification used read-only hosted audits and local fixtures.
- All 49 unit and integration tests, formatting, lint, TypeScript, the frozen install, and the regular and release production builds passed. The full local Chromium, Firefox and WebKit run passed 106 of 111 cases on the first run. The five affected cases and the dock regression across engines passed in the single-worker rerun, which passed all 13 selected cases. The full GitHub Quality run also passed. The suite covers the ledger, isolation, responsive layouts, light and dark snapshots, and the complete email and recovery flow through local Mailpit. [Release Quality run](https://github.com/jmvdc6/money-tracker/actions/runs/53129039942)

## Phase 6.1 · Light glass and action alignment

- Strengthened light-mode translucency, reflected edges and blue-gray depth. The wallet deck, chart, dock and sign-in use the stronger frost. Reading panels use a denser fill with blur and an opaque fallback.
- Grouped the month field and its navigation into a popover so the month trigger and Add transaction stay together on the dashboard. Centered header actions and gave activity details and privacy settings deliberate layouts at narrow widths.

- Verified the dashboard action row at 320, 390, 820 and 1440 px, page-header alignment at 320 px, and label reflow at 200% in Chromium, Firefox and WebKit. Refreshed and reviewed the 48 app captures. Formatting, lint, type checking, 38 unit and integration tests, and the production build passed.
- A single glass bubble now slides between the active dock tabs and moves instantly with reduced motion. The compiled animation passed Chrome checks at 320, 820 and 1440 px in both themes. The database-backed shell regression covers the route transition and reduced motion.

## 1 January 2027 · Phase 6.1 Stack implementation

Stack applies the selected graphite and glacier-blue treatment to sign-in and recovery, Home, Accounts, Activity, classification, Settings and data export. The floating dock has its own space outside the scrolling workspace.

- Home reads the wallet deck from the owner-scoped Accounts query. Its weekly chart uses signed daily centavo values from the overview report. Daily plots, exact-value tables, contributing-record links and masking remain available.
- Review the synthetic [desktop dashboard](../tests/e2e/visual.spec.ts-snapshots/overview-1440-dark-chromium-linux.png), [tablet dashboard](../tests/e2e/visual.spec.ts-snapshots/overview-820-light-chromium-linux.png), [phone weekly chart](../tests/e2e/visual.spec.ts-snapshots/chart-390-dark-chromium-linux.png) and [all app captures](../tests/e2e/visual.spec.ts-snapshots).
- The frozen install, dependency audit, formatting, lint, TypeScript, 38 unit and integration tests, and production build passed. The isolated database passed ledger, RLS and generated-type checks.
- All 108 Chromium, Firefox and WebKit cases passed in the isolated test environment. They cover 48 screenshot comparisons, ledger reconciliation, isolation, masking, export, 320 px layouts, landscape and 200% text. The new dashboard captures also check that their summary amounts stay on one line.
- Physical-device and assistive-technology review remains pending. Phase 7 and deployment retain their separate approvals.

## Phase 6.1 · Prototype review

The owner rejected the first visual direction and selected Stack after reviewing three standalone prototypes with the same synthetic finances. The gallery preserves Lens, Folio and Stack in light and dark. [Design review](design-review/index.html)

## 1 January 2027 · Phase 6.1 Premium UI/UX Redesign

**First visual direction rejected.** Phase 7 remains Budgets. Cloudflare Pages configuration and deployment require visual and explicit release approval.

- Redesigned sign-in and recovery, Home, Accounts, Activity, classification, Settings and personal data export. Shared theme tokens cover typography, translucent navigation, forms, focus, dialog motion, and phone, tablet and desktop layouts.
- The dashboard uses its existing ledger report for positions, monthly figures, category amounts and chart data. The chart adds signed scaling, exact day readouts, pointer and keyboard controls, and a masked state.
- The browser captures from this implementation remain in [the first redesign commit](https://github.com/jmvdc6/money-tracker/tree/61b86eb8b5aa770e38ec65d73a18dc50acf7b318/tests/e2e/visual.spec.ts-snapshots).
- The pinned frozen install, dependency audit, formatting, lint, strict TypeScript, 37 unit and integration tests, and production build passed. The disposable database passed ledger, RLS and generated-type checks. All 105 Chromium, Firefox and WebKit cases passed, including 33 visual cases comparing 48 baselines and checks at 320 px, landscape and 200% text.
- The schema, RLS policies, posting logic, hosted services, package versions and runtime pins are unchanged. Review on physical devices and with assistive technology remains pending.

## 1 January 2027 · Phase 6 overview and MVP

**Implemented and verified on the Money Tracker Free development project.** The dedicated Liquid Glass-inspired redesign follows MVP verification and precedes release.

- Home shows current positions and monthly income, spending, cash movement, signed category totals, recent activity and contributing records. The chart uses the exact daily values from the same monthly SQL queries. Month selection leaves today's wallet balances unchanged.
- Settings shows the PHP and Manila defaults and controls device-level display masking. The owner can download versioned JSON with preserved journal history and exact centavo strings. The initial export limit is 5,000 records.
- Corrected the arithmetic in the original walkthrough. Opening with ₱1,000, receiving ₱500 and spending ₱120 leaves ₱1,380 in total. A ₱200 transfer leaves ₱1,180 in the source wallet and ₱200 in the destination. Editing spending to ₱110 gives ₱1,390. Dashboard, wallet, cash and journal tests assert those figures.
- Rehearsed an upgrade from Phase 5 with an existing wallet and expense. Wallet balances, journal rows and classification snapshots were unchanged. Restoring the fixture reproduced the 14,000-centavo wallet, 1,000-centavo expense, chart source totals, drill records and export counts.
- The fresh database rebuild, generated type comparison, SQL policy tests, 90 browser cases across Chromium, Firefox and WebKit, and 21 visual comparisons passed. The pinned frozen install, dependency audit, 32 unit tests, five integration tests, formatting, lint, strict TypeScript and production build also passed.
- Applied only the approved `20270101001000_overview.sql` to `etpnskvitcoczngpfuve` after matching the file checksum, migration history and dry run. The project had no persisted users or financial rows. Wallet balances and all 16 ledger table counts and digests matched before and after the migration.
- Hosted core, wallet, classification, activity and overview SQL suites passed in rollback-only transactions. The overview fixture reconciled ₱1,380 in wallet balances and ₱380 in cash movement. The edit reconciled to ₱1,390 and ₱390 respectively. Category totals, daily chart buckets, drill records and the cash bridge also matched. Owner isolation, export counts, exact centavo strings and reversed entries passed. Every test rolled back to the pre-test baseline, with zero users or financial rows remaining.
- The hosted audit confirmed RLS coverage across 16 private ledger tables, 12 scoped report policies, three guarded read endpoints and zero write grants for the report reader. Anonymous overview, drill and export requests each returned HTTP 401. Hosted schema type signatures matched the local types after accounting for generator differences.
- The implementation was pushed in commit `d3193d8`. The [GitHub Quality run](https://github.com/jmvdc6/money-tracker/actions/runs/53007766703) passed for that commit. Node 22.24.0, pnpm 11.29.1 and dependency pins stayed unchanged.

## 31 December 2026 · Phase 5 transactions

**Implemented and verified on the Money Tracker Free development project.**

- Activity supports income, expense, transfers with fees, card payments, splits, inline categories, tags, dates and notes. It includes searchable filterable lists, date groups, cursor pagination and revision history.
- Edits post reversals and replacements. Void and restore preserve journal and classification history. Refunds and reimbursements target original lines, share the remaining credit limit and preserve expense classification. Wallet balances update from postings after a write or window refocus.
- The upgrade rehearsal preserved wallet balances, historical postings and labels exactly. The synthetic restore reproduced the 14,000-centavo wallet, 1,000-centavo expense, its classification snapshots and all 16 RLS tables.
- SQL reconciliation matched the plan's fixture at ₱11,590 bank, ₱2,000 savings, −₱800 card, ₱5,000 income and ₱1,710 net expense. Tests cover partial transfer failure, duplicate requests, stale revisions, refund limits, cursor pagination and owner isolation.
- The final run passed all 81 Playwright tests across Chromium, Firefox and WebKit, including 18 visual comparisons. All 30 unit tests and five integration tests passed with the frozen install, dependency audit, formatting, lint, strict TypeScript and production build. Runtime and dependency pins stayed unchanged.
- Applied only the approved `20261231203000_activity.sql` to `etpnskvitcoczngpfuve` after checking the migration hash and dry-run scope. The project had no persisted users or financial data. Counts and digests of prior wallet, ledger and classification tables and per-wallet balances matched before and after.
- Hosted core, wallet, classification and activity SQL suites passed inside rollback-only transactions. No fixtures persisted. Read-only audits verified RLS across 16 private tables and zero invalid journal entries, reversals, credits or archive violations. Anonymous Activity reads returned HTTP 401. Hosted and local type signatures agreed after normalizing generator differences. The local hosted-mode frontend redirected signed-out Activity requests to sign-in.

## 31 December 2026 · Phase 4 classification

**Implemented and verified on the Money Tracker Free development project.** Phase 5 requires its own approval.

- Settings includes editable starter categories for income and expenses, one level of subcategories, tags, icons, display order, search and archive and restore. Inline creation focuses the form and checks for a matching name.
- The migration adds four private RLS tables, scoped commands, version checks and idempotent receipts. Historical snapshots keep the original category and group names and entry tags. Attaching labels to new transactions will arrive with Phase 5.
- A Phase 3 upgrade preserved the existing wallet postings exactly and backfilled nine starter categories for the fixture owner. A clean rebuild passed all SQL assertions. The restore preserved four balanced postings, a 15,000-centavo wallet, 13 private RLS tables and the category and tag snapshots.
- The frozen install, formatting, lint, strict TypeScript, 27 unit tests, five integration tests and the production build passed. The dependency audit reported no known vulnerabilities at verification time. Node, pnpm and dependencies kept their existing versions.
- All 69 Playwright tests passed on the final disposable stack across Chromium, Firefox and WebKit, including 15 visual comparisons. An earlier run caught a signup test entering text before the registration route had finished opening. The test now waits for the registration heading.
- Applied only the approved `20261231123000_classification.sql` to `etpnskvitcoczngpfuve` after matching the file checksum and dry run. The project had no users, wallets or postings. Counts and digests of existing ledger and wallet rows and per-wallet balances matched before and after the migration.
- The hosted core, wallet and classification SQL tests passed in rollback-only transactions. Synthetic wallets reproduced the correct opening and debt signs and backdated balances. The tests verified balanced journal entries, historical label snapshots, two-user isolation, duplicate rejection and archive rules. Counts and balances still matched the baseline after rollback.
- Read-only audits confirmed RLS across 13 private tables and no invalid journal entries, invalid wallet archives or inconsistent category groups. Anonymous label reads returned HTTP 401 and the API rejected requests for the private ledger schema. Hosted type signatures matched local types after accounting for generator differences.

## 31 December 2026 · Phase 3 accounts and wallets

**Implemented and verified on the Money Tracker Free development project.**

- Added cash, bank, e-wallet, savings, credit card, time deposit, investment and custom wallet types. Accounts support groups, an available-balance inclusion setting, opening balances, dated corrections, history, archiving and restoration.
- Wallet amounts come from balanced journal entries. Openings and corrections post against equity. Credits and debt retain their signs. The database rejects repeated operation IDs with different input, stale versions, cross-owner access and archives with a balance or active schedule link.
- Verified the migration sequence against a Phase 2 stack and a fresh database. A synthetic restore preserved both owners, nine accounts, one wallet, one receipt, restricted function ownership and the exact 15,000-centavo balance. RLS covered nine private tables.
- macOS and Ubuntu passed the frozen install, 25 unit tests, five integration tests, formatting, lint, TypeScript and the production build. The lockfile and runtime pins stayed unchanged. The audit found no known vulnerabilities at verification time.
- Chromium, Firefox and WebKit passed all 60 tests with one worker in the disposable Ubuntu VM. This includes 12 visual comparisons. Earlier parallel runs timed out during browser navigation and authentication. The final run used a fresh stack and completed every assertion.
- Applied the approved wallet and identity helper migrations to `etpnskvitcoczngpfuve` after confirming the hashes and exact dry-run scope. Remote history records all three intended migrations. Hosted wallet and ledger checks passed, including owner isolation, schedule and balance archive guards and balanced entries. The wallet fixture transaction rolled back to zero users, postings, wallets and receipts. Anonymous wallet RPC access returned 401.
- Hosted and local wallet API type signatures agree. The local stack still supplies the canonical types for CI. Hosted email delivery to a real team inbox and a manual wallet walkthrough with the owner's account remain open. Cloudflare Pages is scheduled after Phase 6.

## 31 December 2026 · Hosted development setup

**Hosted development verified.** The owner confirmed Free / $0 in Frankfurt and approved only the Phase 2 identity migration. Phase 3 is authorized. The [hosted runbook](HOSTED_SUPABASE.md) covers target verification, migration approval, Auth, Data API and cost controls. Frontend hosting is deferred until after Phase 6.

- The signed-in CLI initially showed one active project, Little Chasen POS. No POS database or keys were accessed. The CLI inventory does not confirm the billing plan or the remaining allowance for each administrator.
- Added a dev-only hosted mode with a pinned project reference, organization, project name and status checks, in-memory public settings and session storage scoped by endpoint. Added read-only SQL checks for the fresh target and migrated identity schema.
- Reviewed the sole migration `20261230000100_identity_and_journal.sql` without changing it. Its Auth trigger covers new users only. Verify an empty target and permissions to create the non-login bootstrap role and trigger before requesting approval. The Phase 2 rebuild and restore results below apply to this same migration.
- macOS passed the frozen install, dependency audit, formatting, lint, TypeScript, 22 unit tests, five integration tests and an unconfigured production build. Five CLI checks rejected hosted build, preview and CI use, a nonlocal build URL and a privileged key. Chrome verified the signed-out routes and widths 320, 390, 820 and 1440 using synthetic loopback settings with external requests blocked. Runtime pins, dependency versions and the lockfile are unchanged.
- Verified a separate Money Tracker organization and healthy `money-tracker-dev` project in eu-central-1. The read-only preflight confirmed PostgreSQL 17, empty Auth and public schema, no naming conflicts and the required permissions. Migration history was empty. Dry run listed only the initial migration and no seeds or separate role file.
- The CLI selected the publishable key for the verified project. Chrome loaded the signed-out hosted configuration on port 5198 with external requests blocked. The existing listener on 5173 was left alone. Previewed the settings diff for the separate hosted configuration.
- Applied only 20261230000100 with Vault changes skipped. Remote and local migration history matched. Scoped Auth and API settings matched the reviewed diff after applying. Verified five RLS tables and ownership policies, four journal triggers and restricted grants. The ledger test transaction passed and rolled back to zero users, transactions and postings.
- Anonymous access returned 401. Two approved temporary identities each read exactly one profile. Private reads and direct writes failed. Auth recovery via a generated link, password update, old password rejection and browser sign-in, reload, sign-out and redirect all passed. Removed both users and their system rows with approval. Real email delivery has not been tested.
- Hosted type generation includes additional PostgREST metadata, different helper defaults and nullable profile view fields. Schema definitions otherwise matched. Keep the local generated types canonical for CI. The profile source has non-null constraints.

## 31 December 2026 · Phase 2 identity and database

**Implemented locally.** See the [roadmap](ROADMAP.md) and [local setup](../README.md#local-setup).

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
