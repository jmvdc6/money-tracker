# Money Tracker · Development plan

**Historical proposal · Approved on 30 December 2026 for Phase 1 only.** See [the maintained roadmap](docs/ROADMAP.md), [decisions](docs/DECISIONS.md) and [current progress](docs/PROGRESS.md) before beginning work.

Build a private, mobile-first ledger for manually tracking money. The first usable milestone answers three questions. How much can I spend today? Where did my money go this month? Can I trace each total to the entries that produced it?

**Recommendation** — Approve Phase 1 only. Use Node 22.24.0 and pnpm 11.29.1 on this machine, develop against local Supabase, and ship the first six phases as an online MVP for evaluation. Keep hosting, personal data and production access out of that milestone. Plan an early runtime upgrade on a supported host before Node 22 reaches end of life.

| Review area | Detail |
| --- | --- |
| Runtime and install | [Workstation findings, 40 package checks, version pins, CI and Pages](docs/planning/toolchain.md) |
| Architecture and money | [Boundaries, schema, posting rules, corrections and reconciliation examples](docs/planning/ledger.md) |
| Product and design | [Sitemap, screen specifications, accessibility, tokens and components](docs/planning/experience.md) |
| Wireframes | [Phone](docs/planning/phone.svg) · [Tablet](docs/planning/tablet.svg) · [Desktop](docs/planning/desktop.svg) |
| Risk and verification | [Security, testing, offline behavior, backups and free-tier limits](docs/planning/assurance.md) |
| Delivery | [Phases and acceptance](#delivery-sequence) · [Repository conventions](#repository-conventions) · [Decisions](#decisions-and-approval) |

## Delivery sequence

The shell comes first. Establish ownership and the smallest balanced journal before accounts, since opening balances are transactions. Move categories ahead of entry so split spending works immediately. Build dashboard aggregates after recording and correcting money works. Defer charts and modules until they have real inputs. No placeholder totals.

One reviewed phase per approval. Each row inherits the [quality checks](docs/planning/assurance.md#phase-gate). Dependencies describe technical prerequisites. They do not grant permission to skip review.

| Phase | Depends on | Scope and evidence required to close |
| --- | --- | --- |
| **1 · Foundation** | Plan approval | Create project instructions and documentation, pin runtime and dependencies, scaffold strict TypeScript, SPA routing and state boundaries, theme tokens, primitives, responsive shell and CI. Prove a clean frozen install on macOS and Linux, no unresolved required peers, one lockfile, green lint, type checks, unit and shell integration tests, Playwright navigation, light/dark snapshots and production build. Record Pages settings without publishing. |
| **2 · Identity and database** | 1 | Local Supabase migrations, Auth, profiles, RLS, restricted grants, journal core, generated types, local email and backup procedure. Verify signup, confirmation, recovery, reload, logout, expired sessions and two-user isolation. Rebuild a fresh local DB, reject unbalanced writes and restore a synthetic dump. Verify a free slot before any separately approved provisioning. |
| **3 · Accounts** | 2 | All wallet types, custom types, groups, opening journal entry, inclusion in available balance, history and archive. Test positive cash and opening debt, replayed creation, corrections, old dates and restoration. Block archiving a nonzero or actively scheduled wallet. Openings never appear as income. |
| **4 · Classification** | 2, 3 | Editable user-owned defaults, categories, one subcategory level, tags and archived labels. Verify duplicate/cycle rejection, owner-safe links, a fast inline create flow, and historical groups after rename or archive. |
| **5 · Transactions** | 3, 4 | Fast income, expense, transfer and card payment, splits, notes, dates, refunds, reimbursements, filters, search, sorting and revision history. Pass the ledger examples including duplicate requests, concurrent edits, failure between legs, undo by reversal and partial refunds. Balances refresh on another session after refocus. |
| **6 · Overview / MVP** | 5 | Available balance, assets, liabilities, net worth, income, expenses, cash movement, category breakdown, latest activity, amount masking, settings and basic personal data download. Pass a fresh-user journey through recovery, wallet, entry, correction, dashboard drill-down and export. Reconcile every displayed figure to SQL. Omit future modules until enabled. |
| **7 · Budgets** | 4–6 | Monthly and custom periods, category limits, history, reminders and progress. Test adjacent periods, overlapping scopes, overspending, credits, changed targets and drill-down to the exact contributing lines. Add dashboard progress. |
| **8 · Savings** | 5, 6 | Target amount/date, optional wallet, contributions, releases and dashboard progress. Demonstrate moving savings and earmarking cash separately, with no duplicate asset, income or expense. Reject over-allocation and flag a shortfall after spending. |
| **9 · Recurrence and bills** | 5, 6 | Recurring templates, custom schedules, subscription list, due/late/paid/skipped states and upcoming dashboard list. Verify month-end, leap day, paused project catch-up, two tabs, reschedule, one-off exception and payment matching. One occurrence can fund at most one live transaction. |
| **10 · Credit and debt** | 5, 9 | Limits, utilization, statements, due dates, debt principal, installments, interest and payoff. Prove a purchase and later payment count once, installment principal totals exactly, statement amounts survive later changes and a credit balance displays correctly. |
| **11 · Reports** | 6–10 | Monthly, annual and custom periods, comparisons, category, income/expense, cash, wallet and net worth series. Verify all charts, accessible tables and filters against the same posting set, including months without activity and revised prior periods. |
| **12 · Portability** | 11 | CSV mapping, preview, error lines, duplicate review, import rollback, CSV/XLSX and complete versioned data export. Verify repeat import, malicious cells, safe spreadsheet types, encoding, row caps and round-trip data reconciliation on synthetic records. |
| **13 · PWA** | 5, 12 | Installable manifest, icons, standalone shell, update prompt, offline status, optional locked read-only snapshot. Test installed iOS and Android, cache inspection, logout, eviction, reconnect and an update during editing. Offline writes require a separate go/no-go decision and replay tests. |
| **14 · Release readiness** | 1–13 | Audit policies, accessibility, headers, dependency advisories, performance budgets, quotas, restore, Auth email and rollback in a safe environment. Present release evidence and migration plan. Apply remote migrations and publish only with specific approvals. After an approved release, smoke-test routing, sign-in, isolation, posting and recovery. |

### MVP acceptance walkthrough

On a phone, register and confirm, select PHP and Manila, open a wallet with ₱1,000 and another with zero. Record ₱500 of income. Spend ₱120 split between food (₱90) and travel (₱30). Transfer ₱200 to the second wallet. Expect ₱1,180 across both, ₱980 and ₱200 respectively, ₱500 income, ₱120 spending and ₱380 net cash inflow. Change travel to ₱20 and the expense total to ₱110. Both the wallet total and net worth become ₱1,190. Check the original in history, mask amounts, reload, export and sign out. A second user sees none of these records.

## Repository conventions

The checkout is empty on `main`, with GitHub `origin` configured, no local commits or tracked files, and no applicable `AGENTS.md` found during inspection. These review materials are the only proposed workspace changes before approval.

### Proposed layout after approval

```text
.github/workflows/quality.yml
.nvmrc  .node-version  package.json  pnpm-lock.yaml  pnpm-workspace.yaml
AGENTS.md  README.md  .env.example
docs/
  planning/                 original review material
  ARCHITECTURE.md  DESIGN_SYSTEM.md  DATABASE.md  ROADMAP.md
  PROGRESS.md  DECISIONS.md  DEPLOYMENT.md
public/                     icons, Pages headers, static assets
src/
  app/                      router, providers, session bootstrap, navigation
  features/
    auth/ accounts/ categories/ transactions/ dashboard/ settings/
    budgets/ goals/ bills/ debts/ reports/ exchange/ offline/
  domain/                   reusable money, ledger contracts, periods
  components/ui/            reviewed shadcn and Radix primitives
  components/finance/       amount, account picker, transaction row, chart frame
  lib/                      Supabase client and generated types, query keys, i18n
  styles/                   Tailwind entry, semantic tokens
  test/                     component fixtures and test setup
supabase/
  migrations/ tests/ seed.sql  config.toml
tests/e2e/                  browser journeys and approved visual baselines
scripts/                    version and quality checks
```

Create folders as used. Most features need routes, UI, schema, data access and colocated tests. Extract shared code only when ownership or reuse is clear. Keep one package and one lockfile.

### Proposed AGENTS.md text

> Before working, read these instructions, applicable nested instructions, README, current progress, the approved roadmap row, related decisions and affected design or database docs. Inspect Git status and existing code. Preserve unrelated changes. Implement one approved phase at a time.
>
> Use exact repository Node and pnpm pins. Use pnpm only, review engines, peers and lifecycle scripts before adding packages, commit only pnpm-lock.yaml, and use frozen installs to verify. Never force resolution or bypass peers. Change runtime pins in one reviewed update across local files, CI, Pages and documentation.
>
> Use strict TypeScript, typed feature boundaries, accessible semantic controls and shared tokens. Keep route components thin. Validate input at both boundaries. Use integer money, balanced append-only postings and idempotent commands. Never derive balances from UI state.
>
> Keep secrets, private financial data, real dumps and banking credentials out of client code, logs, tests and Git. Enforce grants, RLS and ownership for every user object. Use a separate Money Tracker Supabase project. Verify its reference before any remote action.
>
> Add ordered migrations and policy tests for every schema change. Review forward recovery and backup plans, rebuild a disposable local database, regenerate types and reconcile before requesting remote approval. Never change applied migration history. Obtain explicit approval for remote migrations, destructive operations and production deployments.
>
> Run format, lint, typing, unit, integration, browser, visual, frozen-install and production build checks as applicable. Test both users, failure paths, monetary invariants and responsive layouts. Record missing evidence as pending.
>
> Done means acceptance criteria pass, no unexplained regressions or secret exposure, relevant docs and progress are current, and the handoff lists changes, evidence, limitations and next approval. Stop at the phase boundary.

### Documentation ownership

| File | Authoritative content |
| --- | --- |
| `AGENTS.md` | Short standing instructions above, created only after approval. |
| `README.md` | Purpose, supported platforms, exact tool versions, setup commands, environment names, local run, checks and troubleshooting. |
| `docs/ARCHITECTURE.md` | Feature ownership, data flow, query lifecycle, route and offline boundaries. |
| `docs/DESIGN_SYSTEM.md` | Token values, responsive behavior, component states, accessibility and chart examples. |
| `docs/DATABASE.md` | Relationships, RLS and grants matrix, command contracts, reconciliation and migration procedures. |
| `docs/ROADMAP.md` | Accepted scope, dependencies and exit criteria from this proposal. |
| `docs/PROGRESS.md` | Dated phase status, passed and blocked checks, issues and next steps. |
| `docs/DECISIONS.md` | Decision, date, reason, consequences and reconsideration trigger. |
| `docs/DEPLOYMENT.md` | Environment matrix, runtime, quotas, email, release approvals, backup, restore and rollback. |

Promote accepted material into those files during Phase 1 and mark the proposal historical. Update each owning document when its behavior changes. Link to canonical values elsewhere.

## Decisions and approval

| When | Proposed decision | Consequence or unresolved input |
| --- | --- | --- |
| Now | Accept the plan and authorize **Phase 1 only**. | Creates repository conventions and the foundation. No hosting or production change. |
| During Phase 1 | Use the verified Node 22 bridge. Budget a supported macOS upgrade or Linux development host and retest Node 24 by March 2027. | Local browser testing remains limited on this OS. Never silently upgrade the machine or pin an unsupported runtime. |
| Before real data | Use one individual ledger per user, PHP by default, Manila calendar dates, manual balances and no bank connections. | Cross-currency transfers, shared households, exchange rates and live investment prices are out of scope. Currency locks at first posting. |
| Before financial sign-off | Use cash-wallet movement for cash flow, posted spending for budgets, return-date refunds and zero-balance archiving. | Credit purchases and later payments affect different metrics. [Examples](docs/planning/ledger.md#acceptance-fixture) define expected behavior. |
| Before hosting | Confirm free Supabase capacity and separate project, permitted region, already-owned sending domain and acceptable free SMTP provider. | If unavailable, stay local. Never repurpose or modify Little Chasen POS. No paid fallback. |
| Before broader use | Confirm supported devices, session persistence policy, manual backup owner and acceptable recovery window. | Browser token exposure, free-project pauses, delivery limits and lost local snapshots remain risks. No availability guarantee. |
| Phase 12–13 | Review spreadsheet dependency, optional encrypted device storage and whether unsent entries justify added risk. | Default to online writes. Require a separate security review before enabling a queue. |
| Release | Approve each specific remote migration, destructive operation or production publish separately. | Approval of the design or a local phase never authorizes those actions. |
