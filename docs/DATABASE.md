# Database design

For hosted development, follow the [target and migration checks](HOSTED_SUPABASE.md). The preflight and post-migration audit in `supabase/checks` are read-only. Keep the rolled-back write tests in `supabase/tests` isolated from normal development data.

## Phase 2 identity foundation

The [first migration](../supabase/migrations/20261230000100_identity_and_journal.sql) creates five private tables in `ledger`. The [local runbook](../supabase/README.md) covers installation, schema checks and a synthetic restore. The owner approved this migration for the separate development project. It was applied and verified there.

- An insert on `auth.users` creates a PHP profile with two minor digits, en-PH and Asia/Manila plus four system accounts for income, expense, opening equity and adjustment equity. A non-login role owns the private trigger function and can insert only the required columns. The function ignores user metadata.
- Each table has RLS. Only `api` is exposed to the Data API. The security-invoker view `api.profiles` grants authenticated users read access to their own regional settings and ID. Underlying profile reads use `auth.uid()`. Anonymous clients have no access. Clients have no write grants or journal access.
- Transactions own immutable journal entries with unique revisions. Each entry declares 2–1,000 lines. Deferred checks require exactly that many nonzero postings with an exact sum of zero, including after attempted appends. The most negative bigint is excluded so each amount can be reversed. Composite keys keep all references within an owner. The profile constrains all accounts and entries to PHP.
- Generated types cover both schemas for development. Treat private bigint mappings as unsafe for JavaScript arithmetic. Future public money views must cast amounts and sums to strings.

The remaining sections specify the full design. Wallet commands, receipts, corrections, mutable preferences and reporting belong to subsequent phases.

## Phase 3 wallets

The [wallet migration](../supabase/migrations/20261231010000_wallets.sql) adds four RLS tables. Apply the [identity helper migration](../supabase/migrations/20261231010100_wallet_identity.sql) immediately afterward. The managed Auth schema restricts delegation of schema privileges. The second migration binds the call to `auth.uid()` at function definition time and keeps the caller's identity checks.

- `ledger.wallets` attaches metadata to an owner-qualified ledger account. Each owner has unique case-insensitive names, including archived names. A group is a label. Fixed kinds cover cash, bank, e-wallet, savings, credit card, time deposit and investment. Custom labels in `wallet_types` have a fixed asset or liability class.
- `api.wallet_command` takes an operation UUID and JSON command. Its private non-login writer uses a fixed search path, scoped permissions and RLS. The command locks the operation, checks the owner's fingerprint in `wallet_receipts`, locks the wallet for changes and verifies its version. Successful retries return the same ID. A changed request with an existing key fails.
- `api.wallet_list` and `api.wallet_history` return owner-only projections from signed postings. Nonzero opening entries offset opening equity. Zero openings appear in history without zero postings. Corrections target the end of the chosen local day and post the difference against adjustment equity. Later entries are preserved. Neither event touches income or expense. Credit card opening debt is entered as a positive magnitude and sent as a negative position.
- Archiving requires a zero balance and no active `wallet_schedule_links`. Phase 9 will populate these links for active schedules under the same wallet lock. The inclusion flag is limited to eligible assets. The aggregate available balance comes in Phase 6.
- Run [wallet SQL tests](../supabase/tests/wallets.sql) in the local stack and the [read-only audit](../supabase/checks/hosted-wallets.sql) after an approved migration. Expect four protected wallet tables, three public invoker functions, two scoped definer functions, zero invalid archives and zero misclassified lines. On failure stop wallet commands, reconcile receipts and journal lines and use a reviewed forward repair. Never roll back a financial correction by editing postings.

## Phase 4 classification

The [classification migration](../supabase/migrations/20261231123000_classification.sql) adds `ledger.labels`, `ledger.label_receipts`, `ledger.posting_categories` and `ledger.entry_tags`. All four tables use RLS and are private. A scoped non-login writer exposes list and mutation commands through security-invoker functions in `api`. The migration backfills nine starter income and expense categories per existing profile. The new Auth trigger seeds the same defaults for future profiles. It runs after the profile trigger.

- Names are trimmed and case-insensitively unique by owner, kind and parent. Archived labels reserve their names. Parent links use composite foreign keys that require the same owner, kind and a depth-zero target. Kind and parent stay fixed. To reclassify a label, create another and archive the old one.
- A per-owner transaction lock serializes label edits and snapshot capture. Mutation receipts remember an operation fingerprint and resulting label ID. Edits and archive operations require the current version. Archive active children first and restore a parent before restoring a child.
- A posting category snapshot has owner-qualified links to the posting, label and root. The trigger derives names from active labels and checks the income or expense account class. Tag snapshots attach at most once per entry. Rename and archive affect current selection while snapshots keep original names and groups. Existing journal amounts and wallet commands are preserved.
- Phase 5 must write snapshots inside its authorized posting transaction, validate current selections and preserve the original snapshots on reversal. Keep snapshot tables closed to browser writes. Before a Phase 4 migration review [restore](../supabase/README.md) and [policy tests](../supabase/tests/classification.sql). After migration check [aggregate invariants](../supabase/checks/hosted-classification.sql). If a migration fails, pause label changes and review a forward repair.

## Access and migration contract

| Caller                     | Read access                                                                   | Write access                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Anonymous or expired token | No financial rows or user-specific metadata                                   | None                                                                                                              |
| Authenticated owner        | Own rows through explicitly granted, security-invoker API views and functions | Only validated commands for financial mutations, with policy checks for both old and new rows                     |
| Another authenticated user | No visibility into other users, including aggregate and existence leaks       | Reject foreign IDs, even inside splits, joins and command replays                                                 |
| Private command role       | Minimum required privileges with applicable RLS, no BYPASSRLS                 | Narrow, audited functions. Definers stay in private schemas with an empty search path and qualified object names. |

Use a dedicated API schema and default-deny grants. Enable RLS on every user-owned relation when it is created. Derive ownership from the authenticated session. Never trust an owner ID supplied by a client. See the [security checks](planning/assurance.md#threat-model-and-controls).

Write timestamped, forward-compatible migrations. Test a clean local database, previous-schema upgrades, generated type drift, anonymous access and two independent users. Verify backup restoration using synthetic identities. Record reconciliation results before requesting any remote change. Never edit an applied migration, run a remote reset or point this app at Little Chasen POS.

## Relationship map

Each user-owned row includes `user_id` and a stable UUID or composite key. Create unique `(user_id,id)` targets and use owner-qualified foreign keys on **every** relationship, including self-links and join tables. Reject cross-owner references even if an ID is guessed. Use restrictive deletion for journal dependencies. A separately approved account erasure process must handle the entire owner graph.

| Relation                                    | Main fields and relationships                                                                                                                                                                                                                                                           |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.users → profiles`                     | One profile per identity. Base currency, minor unit exponent, locale, IANA zone, theme and privacy defaults. Create profile and system accounts idempotently on onboarding.                                                                                                             |
| `account_types → accounts`                  | Type label and stable accounting class. Account name, class, currency, liquid flag, archive time, system purpose and version. One owner has many accounts. Custom labels must choose asset or liability. Hidden system accounts handle income, expense, opening equity and adjustments. |
| `categories → categories`                   | Kind, parent ID, label, sort, archive time. Only root → child of same type. Reject cycles. Freeze parent and kind after use, replace on reparent. Rename applies to current labels. Keep revision labels in history.                                                                    |
| `transactions → journal_entries → postings` | One logical transaction with current revision, state and version. Many immutable entries with effective date, creation time, purpose, note, reversal link and revision. Two or more signed lines per entry with account, currency, amount, optional category and origin line.           |
| `tags ↔ entry_tags ↔ journal_entries`       | Unique normalized tag names per owner. Attach each at most once per revision. Never multiply money by joining to multiple tags before aggregation.                                                                                                                                      |
| `command_receipts`                          | Unique owner + operation UUID, normalized request fingerprint, outcome IDs and commit timestamp. No raw request log. Keep durable keys for imports and scheduled payments.                                                                                                              |
| `budgets → budget_periods → budget_scopes`  | Series, inclusive start, exclusive end, limit, currency, threshold and category scope. Snapshot participating leaf IDs per period. Preserve prior limits.                                                                                                                               |
| `goals → allocations`                       | Target, date, optional account and archived state. Signed allocation events link wallet and optional funding transaction. History includes release and correction events.                                                                                                               |
| `schedules → occurrences`                   | Template, frequency, interval, weekdays or day anchor, zone, end, amount and auto-post preference. Unique owner + schedule + nominal date. Occurrence has adjusted due date, status and optional unique linked transaction.                                                             |
| `credit_terms → statements`                 | One credit terms record per liability, credit limit, close and due conventions. Statements snapshot cutoff date, opening, charges, minimum, paid and due. Track payment links without a second ledger entry.                                                                            |
| `debt_plans → installments`                 | Liability, initial financed principal, purchase link, schedule, ordinal, principal, interest, due date and occurrence. Unique plan + ordinal. Separate projected from posted interest.                                                                                                  |
| `import_batches → import_rows`              | Source fingerprint, format version, mapping, row number, normalized reference, result and transaction link. Retain minimal provenance. Discard raw files and rejected values after review.                                                                                              |

Index user first, then effective date and ID, account and entry, category and entry, owner and pending due date, and foreign key pairs. Enforce one reversal per original, unique revision identifiers, unique system purposes and owner-scoped normalized names. Use stable cursor sort by date, recorded time and ID. Introduce text search indexes only after query plans justify them.

## Money and dates

- Store signed [PostgreSQL bigint](https://www.postgresql.org/docs/current/datatype-numeric.html) minor units. PHP has 100 centavos per peso. Expose integer **strings** on the wire, including SQL sums, and use TypeScript bigint for arithmetic. Validate decimal input against the currency scale before conversion. Reject invalid grouping, more than two PHP decimals, exponents, zero lines and overflow. Keep aggregates exact even when they exceed individual line limits.
- Use `Intl.NumberFormat` and `Intl.DateTimeFormat` with en-PH, PHP and Asia/Manila defaults. Format integer and fractional parts without floating-point round trips. Convert only scaled plot coordinates after a safe-range check. Tooltips and tables use authoritative amounts. Distribute rounding remainders deterministically in centavos, e.g. ₱100 over three installments is ₱33.34 + ₱33.33 + ₱33.33.
- A profile selects one currency before first posting. Record ISO code and scale on accounting boundaries. Reject mixed currencies and relabeling historical amounts. Future FX needs explicit exchange legs, rate provenance and rounding policy.
- A posted entry carries an explicit local `effective_date` and immutable UTC `recorded_at`. Save the entry zone for audit. The profile zone defines “today” and future defaults. Changing zones never re-buckets posted dates. Filter by half-open local periods. Future items remain scheduled until due. Use separate recorded-time filters to reconstruct what was known at an earlier time.

## Posting model

Debit is positive, credit negative. Assets and expenses normally have positive balances. Income, liabilities and equity normally have negative balances. A transaction is one user action, regardless of the number of lines. Every journal entry sums to zero within one currency.

| Action in pesos                   | Positive lines                           | Negative lines        | Reporting effect                                 |
| --------------------------------- | ---------------------------------------- | --------------------- | ------------------------------------------------ |
| Open bank with 10,000             | Bank 10,000                              | Opening equity 10,000 | Initial wealth only                              |
| Open card owing 500               | Opening equity 500                       | Card 500              | Opening debt only                                |
| Salary 5,000                      | Bank 5,000                               | Income / Salary 5,000 | Income 5,000                                     |
| Split purchase 800                | Expense / Food 600, Expense / Travel 200 | Bank 800              | Expense 800 once                                 |
| Transfer 2,000 with 10 fee        | Savings 2,000, Expense / Fees 10         | Bank 2,010            | Only 10 spending                                 |
| Card purchase 1,200               | Expense / Food 1,200                     | Card 1,200            | Spending now, no cash movement                   |
| Card payment 700                  | Card 700                                 | Bank 700              | Cash out, debt down, no spending                 |
| Card return 200                   | Card 200                                 | Expense / Food 200    | Reduces spending on return date                  |
| Employer reimburses 100 of travel | Bank 100                                 | Expense / Travel 100  | Linked expense recovery, no income               |
| Loan draw 3,000                   | Bank 3,000                               | Loan 3,000            | Financing inflow only                            |
| Loan payment 550                  | Loan 500, Expense / Interest 50          | Bank 550              | Principal lowers debt, only interest is spending |

Use the appropriate system expense or income account with a classification on each relevant line. Transfers between different wallets use one entry. Savings allocations alone create no postings. Manual investment valuations are separately identified balance adjustments against adjustment equity, excluded from earned income, spending and cash flow. Track book values only until valuation work is explicitly accepted.

### Atomic write path

1. Client generates one operation UUID per intended action. Validate and submit a typed command including kind, wallet IDs, decimal strings, split allocations, dates, links and expected revision. Clients cannot choose owner, internal system accounts or arbitrary postings.
2. A single PostgreSQL RPC derives the user from Auth. Reject absent identity. Reserve the receipt under a unique key within the transaction. Concurrent retries wait on that key. Return the previous result for an identical request. Reject different input on the same key.
3. Lock affected records in stable ID order. Check ownership, existing version, active accounts, class, date, currency, tags, category kind, positive amounts and exact split sum. Lock the origin for credits and cap cumulative active returns per line. Recheck after acquiring locks.
4. Construct lines server-side. Insert the journal and related records, update current revision and record receipt together. Immediate constraints validate each row. A deferred database check on the header and affected postings requires at least two nonzero lines and zero sum at commit, including the empty-header case. Restrict posting updates and deletes. Any failure rolls back everything, including the receipt.
5. Return IDs and revision. Refetch dependent views. Validation names offending fields, stale edits offer reload and comparison, and an ambiguous network failure uses the original UUID. Separate business conflicts from unavailable service.

### Corrections, deletion and refunds

- **Edit** locks the logical record and verifies expected version. Append an exact reversal on the old effective date and a replacement on the intended date in one commit. History shows all revisions. Never rewrite the old amount.
- **Delete** previews the effect, requires confirmation and appends only the reversal, marking the logical item void. Undo creates a fresh linked replacement. To avoid broken links, block void or incompatible edits while active refunds, allocations or matched installments depend on the item. Resolve dependent links explicitly.
- **Refund or reimbursement** creates a new event on the actual return date linked to the original expense lines. Default to the original category and allow a different receiving wallet. A later-month refund can produce negative net spending. Show gross and credits. Correcting a refund restores available refundable value.
- **Balance history** sums all entries, including reversal lines, through the requested date. The activity list shows one current revision per active action. Never combine a current-only filter with all reversals or count both headers and lines.

### Authoritative metrics

| Metric                     | Rule                                                                                                                                                                                                                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Available balance          | Sum signed balances of user-selected liquid asset wallets. Cash, bank and e-wallet default on. Exclude credit limits, investment and locked deposits. Show reserved amounts separately.                                                                                                                                               |
| Assets, debt and net worth | Sum positive wallet positions as assets and absolute negative positions as liabilities, including overdrafts and overpaid cards on their actual side. Net worth is the signed sum of every real wallet, including historical balances of later-archived wallets. Exclude system accounts.                                             |
| Income and expenses        | Negate signed income lines. Sum expense lines including credits. Net result is income less expenses. Use line-based category grouping and existence checks for tag filters.                                                                                                                                                           |
| Monthly cash flow          | Define a stable cash perimeter of cash, bank, e-wallet and on-demand savings. Sum movement across this perimeter by action, canceling internal transfers. Exclude opening and valuation entries. Separately show financing, investing and credit payments. Reconcile opening cash + movements + explicit adjustments to closing cash. |
| Budgets                    | Net posted expense lines in the period and recorded scope. Block double inclusion of parent and child. Disallow simultaneous overlapping limits for the same leaf and date. Bar clamps to 0–100%, text retains signed remainder and actual percent. Default warning at 80% and overspent above 100%.                                  |
| Goals                      | Sum allocations less releases. Validate unallocated funds in the selected wallet while locked. A funding transfer and reservation can commit together. Warn on later underfunding without inventing money.                                                                                                                            |
| Credit                     | Owed = max(0, negative of signed card balance). Utilization = owed / positive limit. Missing limit shows unavailable. Preserve over-limit percentages. Statement due differs from current balance.                                                                                                                                    |
| Comparisons                | Prior matching calendar period or preceding equal number of days for custom ranges. Label incomplete periods. Show absolute change with no percent when prior value is zero.                                                                                                                                                          |

### Recurrence rules

Generate due dates deterministically from the original anchor, including every N days, selected weekdays, monthly and yearly schedules. Clamp a missing day to month end without changing next month's anchor. Use the schedule's local date. Ending or editing a series preserves paid history. Keep the nominal key through date exceptions. Changing future templates replaces only unposted occurrences. On login, reconnect and foreground, request bounded server catch-up in order. Default to review before payment. Explicit auto-post uses the same command keyed by occurrence, with a uniqueness constraint and one payment link. No always-on worker is assumed. Match an existing manual payment when available. Voiding a payment reopens review and never silently posts it again.

### Acceptance fixture

Use rows **1–9** of the posting table in order, with savings treated as liquid for this fixture and all rows in one month. Before loan activity the expected balances are bank **₱11,590**, savings **₱2,000**, card **−₱800**. Assets **₱13,590**, liabilities **₱800**, net worth **₱12,790**. Income **₱5,000**, net expenses **₱1,710**, net cash movement **₱3,590**. Opening net worth ₱9,500 plus ₱3,290 net result equals closing net worth. The ₱300 gap between cash movement and net result is increased card debt. Verify every total with independent posting sums and a drill-down. Then repeat with a failed commit, a retry and a backdated edit.
