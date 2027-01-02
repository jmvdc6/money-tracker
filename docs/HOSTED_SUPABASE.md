# Hosted development on macOS

Run the Vite frontend on this Mac and use one dedicated hosted Supabase **Free** project for development and manual integration testing. Use only synthetic financial records. CI, Playwright fixtures, SQL fixture tests and restore rehearsals stay on disposable local stacks. No Docker or local Postgres is needed for hosted development.

## Create the boundary once

1. In [Supabase](https://supabase.com/dashboard/organizations) check the organization plan and [free project allowance](https://supabase.com/docs/guides/platform/billing-faq). A separate **Money Tracker** Free organization keeps team membership separate. Each Owner or Admin has a limit of two active Free projects across organizations. A new organization does not increase that allowance. Stop if Supabase requires an upgrade, payment or changes to Little Chasen POS.
2. Use [New project](https://supabase.com/dashboard/new) in Money Tracker. Enter `money-tracker-dev`, choose Singapore if available, select standard PostgreSQL and enable the Data API. Store a unique generated database password in a password manager. Verify a zero charge. Leave add-ons, branches, external integrations and sample data off. Never import a POS database, token or key.
3. Wait for healthy status. Cross-check the name, organization and reference in the dashboard URL and Project Settings. A reference identifies the project and can be shared for verification. Keep database credentials, access tokens, private API keys, sign-in links and verification codes out of chat, shell history, logs and Git.

## Verify before migrating

Use the [pinned runtime](../README.md#local-setup). Run `nvm use`, `node scripts/check-runtime.mjs` and `pnpm install --frozen-lockfile`. If needed, authenticate through `pnpm exec supabase login` in your private terminal. Use the existing CLI login where available. Never export a token to Vite.

1. Match the requested reference to exactly one healthy `money-tracker-dev` in the intended Free organization using CLI project metadata. Confirm it differs from POS without querying POS. Never use implicit remote targets or link this checkout to another project.
2. On the verified new project only, run the [preflight](../supabase/checks/hosted-preflight.sql) with the CLI's read-only flag. Check the database version, empty Auth and public schema, role permissions and absence of existing application objects. Inspect migration history and a dry run. Pass the exact project reference in place of REF throughout. Do not paste unfiltered CLI output into logs.

```sh
pnpm exec supabase db query --remote=REF --read-only --file supabase/checks/hosted-preflight.sql
pnpm exec supabase migration list --remote=REF
pnpm exec supabase db push --remote=REF --dry-run --skip-vault
```

3. Review the [initial migration](../supabase/migrations/20261230000100_identity_and_journal.sql). It creates the private ledger, profile view, bootstrap role and Auth trigger. It does not backfill existing identities. The fresh target must have no users. See [prior local rebuild and restore evidence](PROGRESS.md) and [recovery guide](../supabase/README.md). If the target contains data or unexpected history, stop and reconcile before any change.
4. **Stop for explicit migration approval** naming the exact project reference and pending migration files. Recheck the target and file hashes immediately before applying. Exclude Vault updates, seeds and unrelated roles. If a migration fails, suspend signups, inspect history and review a forward fix. Never reset a remote database, edit applied history or retry blindly.

## Configure the project after approval

Use the [hosted settings file](../config/hosted/supabase/config.jsonc) for the development project. Preview the declared differences with `pnpm exec supabase config diff --workdir config/hosted --remote=REF` before any update. Confirm the exact reference and review only declared changes. Keep hosted mail limits, MFA and unrelated services unchanged. Never push the root local stack configuration. Port 5198 gives hosted development a separate browser origin from the loopback test stack.

- Local config.jsonc does not configure a hosted project. In [Data API settings](https://supabase.com/docs/guides/api/using-custom-schemas), expose only `api` after migration. Keep `ledger` private. Use the migration's narrow grants. Skip the broad grants shown in generic examples.
- In Authentication, enable email and password, require email confirmation, disable anonymous sign-ins and set a 12-character password minimum. Align email OTP expiry and access token lifetime to 900 seconds and keep refresh token rotation enabled. Keep normal hosted rate limits.
- Before release set the [Site URL](https://supabase.com/docs/guides/auth/redirect-urls) to `http://127.0.0.1:5198`. Allow the exact redirect `http://127.0.0.1:5198/auth/callback`. After the canonical Pages hostname is verified, follow the [release redirect steps](DEPLOYMENT.md#cloudflare-pages) and retain the development callback. Keep the allowlist limited to exact callback URLs.
- Put only `MONEY_TRACKER_PROJECT_REF=REF` in ignored `.env.hosted.local` at the repository root, replacing REF with the verified value. Run `pnpm dev:hosted`. Vite checks the reference, organization, exact project name and healthy status with the CLI on startup. It derives the project URL and selects just the [publishable key](https://supabase.com/docs/guides/api/api-keys) in memory. No private key is needed. Restart after a key change. Normal builds accept only loopback settings or an unconfigured shell. Hosted mode is disabled for builds, preview and CI.

## Verify identity and the journal

1. Check migration history and compare generated `api,ledger` types to the reviewed types. Run [the read-only audit](../supabase/checks/hosted-identity.sql) with the same explicit target and read-only flag. Expect five RLS tables, five ownership policies, four journal triggers, true privilege checks and zero missing profiles, incomplete system accounts or invalid entries. An empty journal alone cannot prove rejection of invalid writes.
2. Test registration and confirmation with an authorized team inbox. Open the latest link in the same browser profile and origin. Check sign-in, reload, Settings sign-out, protected-route redirect and password reset. The [built-in email provider](https://supabase.com/docs/guides/auth/auth-smtp) restricts delivery to team addresses and currently allows two messages per hour per project. Do not add administrators for test email or disable confirmation. A dashboard-created, confirmed synthetic user can exercise a second identity without sending mail.
3. In independent browser profiles, confirm each user sees exactly their own profile. Verify foreign filters return no rows, anonymous reads and profile mutations fail, and the private ledger is unavailable through the Data API. Never share tokens or network captures.
4. Verify a balanced pair, rejection of empty and unbalanced entries, cross-owner links, late appends and immutability under a rolled-back synthetic transaction on the checked development target. Review the exact write scope first. Keep `pnpm test:db` and `pnpm test:e2e` loopback-only. Record hosted evidence separately from local evidence.

## Verify wallet migrations

Treat the two wallet migrations as one approved change. Check the local rebuild and restore evidence, inspect an explicit-target dry run and confirm no unrelated migration, role file or seed would be applied. After applying, run the [read-only wallet audit](../supabase/checks/hosted-wallets.sql). Expect four restricted wallet tables, three guarded API functions, two scoped writer functions and zero invalid archives or misclassified lines. The [wallet SQL assertions](../supabase/tests/wallets.sql) create synthetic fixtures inside a transaction that ends in rollback. Run them on a verified disposable database or on the empty development project with explicit approval for the fixture transaction. Confirm the row counts are unchanged afterward.

## Verify the overview migration

Compare the exact migration dry run and pre-migration wallet balances and journal rows on the dedicated development project. After approval and application, run the [read-only overview audit](../supabase/checks/hosted-overview.sql). Expect three guarded API reads, three scoped reader functions, 12 owner policies and zero reader write grants. The [overview SQL assertions](../supabase/tests/overview.sql) reconcile wallet balances, monthly cash movement, daily chart totals and signed category drill records. They also check owner isolation and export counts and amounts. Run hosted fixtures only with explicit approval and confirm that post-rollback counts and digests equal the pre-test baseline.

## Verify the budgets migration

Confirm that the explicit-target dry run lists only `20270102000100_budgets.sql` and obtain approval before applying it. Keep backups and approval records outside the application. After approval, compare the existing ledger and wallet evidence, then run the [read-only budget audit](../supabase/checks/hosted-budgets.sql). Expect four restricted tables, three guarded RPCs, three scoped functions, zero financial write grants and zero incomplete or overlapping periods. The [budget SQL regression](../supabase/tests/budgets.sql) uses rolled-back synthetic rows and belongs on the isolated local stack.

The approved hosted migration was applied and verified on 2 January 2027. See the [rollout record](PROGRESS.md#phase-7--budgets).

## Cost and release controls

Check [pricing](https://supabase.com/pricing) and organization Usage before onboarding and periodically during development. Stay below 500 MB database storage per project and the shared free quotas including 5 GB egress. Keep storage uploads, paid compute, branching, custom domains, paid mail, PITR and external services off. Use short manual sessions. Allow idle projects to pause after a week. Check status again after resuming. Keep encrypted backups outside the repository before later schema changes.

Phase 6.2 authorizes Cloudflare Pages for the approved Stack interface with the existing Money Tracker backend. Follow the [release controls](DEPLOYMENT.md) and preserve the existing ledger and Auth data. Keep production verification evidence separate from development and local fixture tests.

## Verify the Savings migration

On the verified `money-tracker-dev` reference, the dry run must list only `20270102050000_savings.sql`. Obtain approval before applying it. Confirm a current encrypted backup and restore it in isolation. Compare existing Auth identities, wallet balances, journal and Activity history, and budget results before and after migration.

Run the [read-only Savings audit](../supabase/checks/hosted-savings.sql) on the same project. It checks the three private tables, four authenticated functions, effective role grants, contribution and release consistency, and active links to posted transfers. Keep [synthetic Savings tests](../supabase/tests/savings.sql) on the disposable local stack. If verification fails, keep the compatible frontend available and investigate a forward database repair before changing hosted data again.

The approved Savings migration was applied and verified on 2 January 2027. See the [rollout record](PROGRESS.md#phase-8--savings).

## Verify the Bills migration

The explicit-target dry run on `money-tracker-dev` must list only `20270102060000_bills.sql`. Obtain approval before applying it. Verify a fresh encrypted backup in isolation and compare existing Auth, ledger, wallets, budgets and Savings before and after migration.

Use the [read-only Bills audit](../supabase/checks/hosted-bills.sql) to check private tables, RPC grants, wallet archive guards and live payment links. Keep [calendar and payment fixtures](../supabase/tests/bills.sql) on the disposable local stack. The frontend hides Bills until its RPCs are available. If verification fails, retain a compatible static frontend and investigate a forward repair before changing the database again.
