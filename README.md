# Money Tracker

A mobile-first personal finance tracker for manual entry. Open Accounts to set up PHP wallets and Activity to record expenses, income, transfers and card payments. Home shows ledger-derived balances and monthly figures with charts and contributing records. Use synthetic data only.

[Sign in](tests/e2e/visual.spec.ts-snapshots/sign-in-1440-light-chromium-linux.png) · [Accounts on phone](tests/e2e/visual.spec.ts-snapshots/accounts-390-light-chromium-linux.png) · [Activity on phone](tests/e2e/visual.spec.ts-snapshots/activity-390-light-chromium-linux.png)

Phase 6.1 applies the approved Stack direction through the shared [design system](docs/DESIGN_SYSTEM.md). The release is live at [Money Tracker](https://money-tracker-euy.pages.dev). Review the responsive light and dark [screen captures](tests/e2e/visual.spec.ts-snapshots). [Phase 7 remains Budgets](docs/ROADMAP.md).

## Hosted development on this Mac

Use the [hosted setup and verification guide](docs/HOSTED_SUPABASE.md) for the separate **money-tracker-dev** Free project. After the target is verified, configured and migrated with approval, run `nvm use`, `pnpm install --frozen-lockfile` and `pnpm dev:hosted`. Open [Money Tracker](http://127.0.0.1:5198). Keep the CLI signed in locally. The ignored `.env.hosted.local` contains only the verified project reference. No Docker is needed for this workflow. Follow the [Phase 6.2 release settings](docs/DEPLOYMENT.md) for Cloudflare Pages.

### Try the account workflow

1. Register using your Supabase team email and a unique test password. Open the confirmation link in the same browser. The hosted email provider restricts recipients and rate limits delivery. See the [hosted guide](docs/HOSTED_SUPABASE.md).
2. Open **Accounts → Add account**. Try Cash with ₱500 and Credit card with ₱100 owed. The card displays −₱100. Mark liquid wallets for inclusion in the future available-balance calculation.
3. Select the cash wallet. **Correct balance** records a new adjustment to the closing balance on that day. A backdated correction also affects every subsequent balance. Filter history by date to check the result.
4. Correct the balance to zero and choose **Archive account**. Restore it from the Archived list. The full history stays intact.

### Organize categories and tags

Open **Settings → Categories** for editable income and expense defaults. Use the plus button on a category to add one level of subcategories. Edit a category to change its name, icon or display order. Open **Settings → Tags** to create and search tags. The archived list holds labels that can be restored. Archive a category’s active subcategories before archiving their parent, and restore the parent first.

### Record and correct transactions

1. Select **Add transaction** on Home or Activity. Enter an amount, wallet, date and category. Add splits that equal the total, create a category inline, and add tags or a note.
2. For a transfer or card payment, choose separate wallets. A fee has its own expense category. Accounts shows the posted movements and their running balances.
3. Open an expense to record a refund or reimbursement against one original line. Choose the receiving wallet and stay within the remaining refundable amount.
4. Use **Edit transaction**, **Void transaction** or **Restore transaction** and inspect **View history**. These actions add journal records and preserve the original posting. Use the Activity date, wallet, type, category, tag and amount filters to find entries.

Transaction entry requires the Phase 5 migration. It has been applied and verified on the dedicated Money Tracker Free development project.

### Review the overview and download your data

- Home shows today's available balance, assets, liabilities and net worth. Choose a month for income, spending and cash movement. Select a figure or spending category to see its contributing records. The weekly chart compares income and spending. Switch to Daily for the signed plot and exact-value table. The wallet deck links to live account details.
- Use **Mask amounts** on Home or in Settings to hide saved amounts and charts on this device. Settings also shows the PHP and Manila workspace defaults.
- Open **Settings → Download personal data** for owner-only JSON with original and reversed entries. This MVP download contains unmasked amounts in centavos and supports up to 5,000 records.
- The overview and download are available on the verified Money Tracker Free development project. The disposable local stack supports regression testing.

### Set spending limits

Open **Settings → Budgets**. Choose a calendar month or inclusive custom dates, expense categories, a limit and a warning threshold. Current budgets appear on Home. Open a budget to see the exact signed contributing lines, review limit history or add its next period. Credits reduce spending on their posting dates and the original ledger records stay available.

### Save for a goal

Open **Settings → Savings** to add a target with an optional date and preferred wallet. Active goals appear on Home. **Earmark funds** reserves money in a wallet. **Move and earmark** posts a transfer and reserves the money in the destination in the same commit. Use **Release funds** from a contribution to remove part or all of its reservation. You can archive a goal after releasing its funds and restore it later with its history intact.

Savings reserves existing assets. Spending can leave a wallet short of funds for its reservations. Savings shows that shortfall and checks unreserved funds before accepting a new contribution. Savings is available on the verified Money Tracker Free project.

### Plan recurring bills and transactions

Open **Settings → Bills and schedules**. Add a bill, subscription or recurring expense, income or transfer. Choose a one-time date or a daily, weekly, monthly or yearly interval. Weekly rules accept selected weekdays. Month-end and leap-day rules keep their original day for later dates.

Home shows overdue items and dates due in the next 30 days. Use **Check due bills** to load more missed dates when prompted. Open an occurrence to record a payment, match an existing transaction, skip it or move just that date. Pause a schedule to stop reminders and automatic posting. Resume to catch up. End a schedule to preserve payment history and cancel its future unpaid dates.

Payments use the existing ledger. Manual review is the default. If you enable automatic posting, Money Tracker records due transactions when you open or refocus the app, including missed dates. Possible existing payments and voided payments go to review. Savings and the other existing modules work with the current hosted database while the Bills migration awaits approval.

## Local setup

Use **Node 22.24.0** with bundled Corepack and **pnpm 11.29.1**. Run the app and local Supabase services together on Ubuntu 24.04 with `psql` installed (`postgresql-client`), or use a [supported local runtime](https://supabase.com/docs/guides/local-development/docker-and-native-runtimes). The native backend requires macOS 14+ on Apple silicon. On this Mac running 13.2.1, use a Linux VM with its own browser or a compatible Docker engine. The frontend checks alone work on this Mac.

Start in the repository root with nvm available.

```sh
nvm install
nvm use
corepack enable pnpm
corepack pnpm@11.29.1 --version
node scripts/check-runtime.mjs
pnpm install --frozen-lockfile
pnpm local:start
pnpm dev
```

Open [Money Tracker](http://127.0.0.1:5173). Use the exact IP and port for email callbacks. Register with a made-up address such as `demo@example.test` and a unique test password. Open Mailpit at the address printed by `pnpm local:start` and follow the newest link within 15 minutes in the same browser. Sign in and check Settings for sign-out. Forgot password uses the same inbox.

Startup writes only public client settings and the test inbox URL to ignored `.env.local`. Restart Vite or rebuild after changes. Missing settings show a setup message. No hosted project or credentials are needed. See the [local database guide](supabase/README.md) for generated types, diagnostics and restore checks. Stop the server with Ctrl+C and run `pnpm local:stop` when finished.

In each new terminal run `nvm use` before using pnpm. Without nvm select the exact Node release from [.node-version](.node-version) before enabling Corepack.

## Verify changes

Formatting, lint, type checks, Vitest, audit and the unconfigured build run directly on this Mac. Keep a disposable local stack running for SQL, schema comparison and browser tests. Build after local startup so Playwright uses the current local URL. Browser tests create users and inbox messages. Never aim them at hosted Supabase.

```sh
pnpm check:runtime
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:integration
pnpm test:db
pnpm db:types:check
pnpm audit
pnpm build
pnpm preview
```

Stop the interactive preview before browser tests. Playwright starts its own preview on 127.0.0.1:4173. Use a disposable Ubuntu 24.04 environment for the full browser gate. The first command below installs browser binaries and OS libraries.

```sh
pnpm exec playwright install --with-deps --only-shell chromium firefox webkit
pnpm test:e2e
```

For a quick check on macOS with Chrome installed, run `PW_SYSTEM_CHROME=1 pnpm test:e2e --project=chromium tests/e2e/shell.spec.ts` after building. Playwright officially requires macOS 14+ for local support. Linux owns the visual baselines. For intentional design changes generate candidate screenshots on Linux with `pnpm test:e2e --project=chromium tests/e2e/visual.spec.ts --update-snapshots=changed`. Review the actual differences before committing. CI never refreshes snapshots.

## Dependency changes

Use pnpm exclusively. Before editing dependencies inspect `pnpm view <package>@<version> engines peerDependencies peerDependenciesMeta`. Compare required peers and platform support to current pins. Resolve an intentional manifest change with `pnpm install --lockfile-only --ignore-scripts`, review the diff, advisories and requested builds, then test a fresh frozen install. Use exact direct pins and commit the manifest and pnpm lock together. No install scripts have been authorized. Never force a resolution or introduce a second lockfile. Run `pnpm format` for formatting fixes.

## Troubleshooting

| Symptom                                       | Action                                                                                                                                                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS dyld error before Node starts           | Run `nvm use` and `hash -r` first. Check `type -a node npm pnpm corepack`. A newer default Node fails on this workstation.                                                                   |
| Wrong package manager or shim                 | Re-enable Corepack under the pinned Node, check `pnpm --version`, then repeat the runtime guard. Keep signature checks enabled.                                                              |
| Engine, peer or frozen lock failure           | Compare pins and `pnpm why <package>`. Resolve a compatible set and review an intentional lock update. Leave strict settings enabled.                                                        |
| Native binding fails                          | Check architecture, OS support, optional packages and requested scripts. Install independently on each platform. Never transfer node_modules.                                                |
| Missing browser or unexpected screenshot diff | Verify browser installation has finished, use the pinned Playwright release and Ubuntu 24.04 with Liberation Sans. Inspect test-results before updating any baseline.                        |
| Setup required                                | Allow site storage. For manual testing check the CLI login and hosted reference and use `pnpm dev:hosted`. For loopback checks run `pnpm local:start`, restart Vite and rebuild the preview. |
| Email link unavailable                        | Check the exact origin and browser profile. Request a new link and open only the latest message.                                                                                             |

## Project guide

Start with [AGENTS.md](AGENTS.md), [progress](docs/PROGRESS.md), [roadmap](docs/ROADMAP.md) and [decisions](docs/DECISIONS.md). Reference [architecture](docs/ARCHITECTURE.md), [design system](docs/DESIGN_SYSTEM.md), [database](docs/DATABASE.md) and [deployment](docs/DEPLOYMENT.md) as applicable. Work on one approved phase at a time.
