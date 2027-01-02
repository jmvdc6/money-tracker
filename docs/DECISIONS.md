# Decisions

## Phase 9 · Recurrence and bills

- Generate dates from the original Manila calendar anchor. Keep nominal dates stable through one-off reschedules. Preserve earlier rules and settled occurrences when a future rule changes.
- Keep catch-up bounded and driven by foreground use. Send upcoming reminders within the app. Manual review is the default and automatic posting uses the same guarded Activity command.
- Serialize matching and posting on the Activity owner lock. Retain links to voided payments and reopen those dates for review. Block a second live payment, including restoration of a replaced payment.

## Phase 8 · Savings

- Treat a goal as a claim on an existing wallet balance. A reservation and its releases are append-only events. A move and earmark uses one existing transfer and records the reservation atomically. Store money once in the ledger.
- Reject new reservations above unreserved funds and let ordinary spending expose a wallet-wide shortfall. Retain a linked transfer's money and date while its contribution remains reserved. Release metadata before changing that transfer.
- Use the existing progress indicator and shared Stack controls. Keep Savings optional until the new RPCs are available. Keep the layout and wallet-deck interactions at their existing entry points.

## Phase 7 · Budgets

- Store separately dated budget periods. Users can carry a limit forward with **Add next period**. Preserve scope membership and names per period, and append revisions when an active or upcoming period’s limit or warning threshold changes.
- Use the existing signed expense projection through the current Manila day. Credits count on their posting dates. Show warning and overspending reminders in the workspace.
- Keep the live frontend compatible while the database update is pending. The Settings link and Home progress appear once the hosted API is available.

## 1 January 2027 · Overview and MVP

- Keep the workload read-only and calculate figures from postings. Align the daily and category charts, summary cards and drill-downs with the same database functions.
- Define cash as cash, bank, e-wallet and savings wallets, independent of the available-balance toggle. Separate opening and adjustment entries in the cash bridge.
- Build charts from CSS and keep the pinned dependencies. Keep the current visual system until the separate Liquid Glass-inspired redesign.
- Keep display masking on the device and cap the owner-only MVP download at 5,000 records. Complete portability remains Phase 12.

## 31 December 2026 · Transactions

- Keep one current revision pointer beside immutable journal postings and metadata. Use signed reversals and a new posting for edits, and a new posting to restore a voided transaction.
- Allocate each refund or reimbursement to one original expense line. Multiple credits can share the remaining limit under an owner-level write lock. Require an active wallet for commands affecting its balance.
- Keep the entry screen's last wallet and operation token in memory. Wallet totals and daily movement remain derived from the database.

## 31 December 2026 · Classification

- Store categories and tags together under stable owner-scoped label IDs. The category kind and root-depth constraint enforce a one-level hierarchy. Keep kind and parent fixed and reserve archived names so restoration is predictable.
- Keep the starter set editable per owner. Seed six expense categories and three income categories. Users create tags as needed.
- Store the category, root and tag names alongside posting and entry IDs at write time. Renames update the picker. Historical labels and groups retain their original names.

## 31 December 2026 · Accounts

- Store group names as optional wallet labels. Custom type names are reusable within one owner and retain their chosen class. Account type and opening date stay fixed after creation.
- Represent a correction as a new signed adjustment to the closing balance for the chosen Manila date. Preserve earlier entries and apply later movements to the adjusted balance. Zero openings need no journal lines.
- Keep wallet tables private and expose only owner-scoped commands and projections. Use a narrow writer role with RLS. The database checks receipts and versions in one transaction. The schedule-link table provides the archive guard ahead of Phase 9.

## 31 December 2026 · Hosted development

- Use a dedicated Supabase Free project for development and manual testing from macOS 13.2.1. Keep disposable Linux stacks for automated fixtures, migration rehearsal and recovery checks. Never share the POS project's database or keys.
- Use the existing pinned CLI and the verified project reference in an ignored file. Derive the public settings in memory at startup. Keep hosted mode out of automated builds and CI.
- Configure Cloudflare Pages after Phase 6. This decision covers hosting selection only. Migration and deployment approvals remain separate.

## 31 December 2026 · Identity and database

- Pin Supabase CLI 3.8.0 and commit the separate service manifest `supabase.lock` for reproducible local stacks. Use PostgreSQL 17 and local Mailpit. Keep the experimental stack unlinked and restrict client configuration to loopback until a hosting review.
- Keep sessions scoped to the tab by default. Support opt-in persistence. Separate the email [PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow) so a password reset cannot open the workspace. This requires the latest email link and the original browser.
- Expose one owner-filtered read model. Limit the Auth trigger to creating regional defaults and system accounts. Defer financial commands until their idempotency and reconciliation tests can ship together.
- Seal each entry with an immutable line count to reject even balanced additions after posting. Revisit the 1,000-line limit and measure deferred checks before large imports.

## 30 December 2026 · Foundation

| Decision                                                               | Reason                                                                                                                                                                        | Revisit                                                                                                                                    |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Node 22.24.0, pnpm 11.29.1 and TypeScript 6.0.3                        | The active Node 26 fails on macOS 13.2.1. Node 24 targets a newer OS. TypeScript 7 exceeds the typed lint tooling’s peer range. [Compatibility review](planning/toolchain.md) | Recheck updates monthly. Move to a supported newer LTS on an updated workstation or Linux by March 2027, ahead of Node 22 EOL on April 30. |
| One pnpm package with no lifecycle build approvals                     | Keep the initial dependency tree auditable. Frozen installs succeeded without extra scripts.                                                                                  | Review any new package, native binary or script before allowing it.                                                                        |
| React Router in library mode, static Vite output                       | Private workflows do not need server rendering. Keep the delivery layer small.                                                                                                | Reconsider if a privileged server feature or server-managed session becomes necessary.                                                     |
| Local shadcn-style primitives over Radix                               | Own accessible controls and styles locally. Only button, dialog and radio selection are needed now. No CLI dependency.                                                        | Review component additions and generated diffs individually.                                                                               |
| Defer packages until the owning phase                                  | The shell has no remote data, financial entry, tables, charts or PWA cache. Avoid unnecessary runtime surface.                                                                | See the [package matrix](planning/toolchain.md#package-matrix) before each new slice.                                                      |
| Linux visual baselines and uncached CI installs                        | Deterministic browser versions and a fresh dependency resolution check on every run.                                                                                          | Reconsider caching only if the measured free-tier budget requires it.                                                                      |
| Manual financial entries with one base currency and immutable postings | Balances and reports must reconcile. Transfers, repayments and credits have distinct effects.                                                                                 | Add FX or shared ledgers only after explicit design review.                                                                                |
| Online writes and private offline storage disabled                     | Avoid conflicting postings and device disclosure before the security model is tested.                                                                                         | Phase 13 review.                                                                                                                           |
