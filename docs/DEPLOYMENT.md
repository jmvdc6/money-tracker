# Delivery and hosting

Phase 2 runs locally. Do not publish the loopback build. No GitHub push, remote provisioning, live Pages configuration or deployment is needed for local verification.

## Reproducibility

Run [local setup and checks](../README.md). Keep .nvmrc, .node-version, engines.node and NODE_VERSION identical. Keep packageManager, engines.pnpm and PNPM_VERSION identical. The [runtime guard](../scripts/check-runtime.mjs) checks actual versions and conflicting package-manager lockfiles before installation.

[Quality](../.github/workflows/quality.yml) uses Ubuntu 24.04 and SHA-pinned actions with read-only repository permissions, uncached frozen installs and no deploy job. The job starts a disposable native Supabase stack, checks SQL policies and generated types, builds with the public test configuration and stops services after testing. Pull requests run Chromium checks. Main and manually dispatched builds add Firefox and WebKit. Jobs time out after 15 minutes and cancel superseded runs. Tracing and artifact uploads are disabled to protect authentication data. Check actual account consumption and disable paid overages before enabling external workflows.

## Cloudflare Pages settings for a future authorized project

Set both production and preview explicitly, then compare version output in their build logs. Keep auto-publishing disabled. Do not connect a production backend to an untrusted preview.

| Field                   | Value                                                                                                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build system            | v3                                                                                                                                                                                           |
| Root / output           | Repository root / `dist`                                                                                                                                                                     |
| NODE_VERSION            | `22.24.0`                                                                                                                                                                                    |
| PNPM_VERSION            | `11.29.1`                                                                                                                                                                                    |
| SKIP_DEPENDENCY_INSTALL | `1`                                                                                                                                                                                          |
| Build command           | `node scripts/check-runtime.mjs && pnpm install --frozen-lockfile && pnpm build`                                                                                                             |
| Application variables   | Phase 2 accepts only loopback VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Review and allowlist the exact hosted project URL in Vite and the Auth adapter before any future release. |

Fail on a missing or mismatched tool. Verify direct SPA navigation, redirects, assets, headers, secret exclusion and current free limits before publication. Include no service credentials, database connection strings or SMTP secrets in client variables.

## Operations before any release

1. Check the [provider quotas and controls](planning/assurance.md#free-tier-operating-envelope). Confirm a free Supabase slot with all relevant owners and admins. Use only a separate Money Tracker project. Verify references, isolated test data, callback allowlists, verified free SMTP delivery and recovery. Remain local if capacity, mail delivery or approval is missing.
2. Follow the [backup and restore procedure](planning/assurance.md#portability-backup-and-recovery). Store encrypted, off-site schema and explicit data exports outside the repository. Restore in isolation and compare owners and balances before an approved migration.
3. Review migration diffs, build evidence, security policies, quota headroom and compatible previous artifacts. Obtain separate explicit approval for remote migrations, destructive operations and production deployment.
4. After release verify deep links, Auth, recovery, isolation and posting reconciliation. On failure pause writes if needed, restore a compatible static artifact and review a forward database repair. A frontend rollback does not reverse ledger activity.
