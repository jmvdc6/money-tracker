can# Delivery and hosting

Phase 6.2 releases the approved Stack design to Cloudflare Pages. Use the dedicated `money-tracker-dev` Supabase Free project and keep automated fixture databases isolated. A frontend release requires an approved revision. Remote migrations and destructive changes require separate approval.

## Reproducibility

Run [local setup and checks](../README.md). Keep .nvmrc, .node-version, engines.node and NODE_VERSION identical. Keep packageManager, engines.pnpm and PNPM_VERSION identical. The [runtime guard](../scripts/check-runtime.mjs) checks actual versions and conflicting package-manager lockfiles before installation.

[Quality](../.github/workflows/quality.yml) uses Ubuntu 24.04 and SHA-pinned actions with read-only repository permissions, uncached frozen installs and no deploy job. The job starts a disposable native Supabase stack, checks SQL policies and generated types, builds with the public test configuration and stops services after testing. Pull requests run Chromium checks. Main and manually dispatched builds add Firefox and WebKit. Jobs time out after 15 minutes and cancel superseded runs. Tracing and artifact uploads are disabled to protect authentication data. Check actual account consumption and disable paid overages before enabling external workflows.

## Cloudflare Pages

Use [Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) and grant the Cloudflare GitHub app access to `jmvdc6/money-tracker` only. Use the Free plan and the assigned `pages.dev` hostname. Use manual production builds and disable preview builds. Add the release variables in Production only.

| Field                                          | Value                                                                                                        |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Build system                                   | v3                                                                                                           |
| Production branch                              | `main`                                                                                                       |
| Framework preset                               | None                                                                                                         |
| Root / output                                  | Repository root / `dist`                                                                                     |
| NODE_VERSION                                   | `22.24.0`                                                                                                    |
| PNPM_VERSION                                   | `11.29.1`                                                                                                    |
| SKIP_DEPENDENCY_INSTALL                        | `1`                                                                                                          |
| Build command                                  | `node scripts/check-runtime.mjs && pnpm install --frozen-lockfile && pnpm build:release`                     |
| MONEY_TRACKER_RELEASE_SUPABASE_URL             | `https://etpnskvitcoczngpfuve.supabase.co`                                                                   |
| MONEY_TRACKER_RELEASE_SUPABASE_PUBLISHABLE_KEY | The verified project's `sb_publishable_…` key from Supabase Project Settings → API Keys                      |
| MONEY_TRACKER_RELEASE_ORIGIN                   | Assigned HTTPS production origin, such as `https://money-tracker-jmvdc6.pages.dev`, without a trailing slash |

Check the exact Node and pnpm versions in the build log. Release mode requires the verified Supabase URL, a publishable key and a canonical Pages origin. The app enables Auth and API calls only at that origin. Service credentials, database connection strings and SMTP secrets belong outside the build. Protect the site with the static headers in `public/_headers`. Pages serves deep links through its default SPA fallback. Verify direct navigation to `/accounts` and `/auth/callback` and inspect the deployed headers.

Record the stable URL and verified commit. In [Supabase Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), set Site URL to the stable Pages origin. Add that origin followed by `/auth/callback` and retain the exact `http://127.0.0.1:5198/auth/callback` development redirect. Use the verified Money Tracker project only. Keep the allowlist explicit and keep email confirmation enabled.

## Operations before any release

1. Check the [provider quotas and controls](planning/assurance.md#free-tier-operating-envelope). Confirm the existing Money Tracker project and Pages account remain Free. Verify references, isolated test data, callback allowlists and recovery. Verify delivery privately with an authorized project team inbox for limited testing. Public registration requires a verified free SMTP sender because [Supabase's built-in mail](https://supabase.com/docs/guides/auth/auth-smtp) is limited to team addresses.
2. Follow the [backup and restore procedure](planning/assurance.md#portability-backup-and-recovery). Store encrypted, off-site schema and explicit data exports outside the repository. Restore in isolation and compare owners and balances before an approved migration.
3. Review migration diffs, build evidence, security policies, quota headroom and compatible previous artifacts. Obtain separate explicit approval for remote migrations, destructive operations and production deployment.
4. After release verify deep links, registration, confirmation, sign-in, session persistence, recovery, isolation and posting reconciliation. Keep synthetic writes on the disposable stack. Use a designated account for a hosted walkthrough and obtain scoped approval before deleting any hosted identity or financial data. On failure pause writes if needed, restore a compatible static artifact and review a forward database repair. Ledger history survives a frontend rollback.
