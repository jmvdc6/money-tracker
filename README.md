# Money Tracker

A mobile-first personal finance tracker for manual entry. Phase 2 adds local email registration, confirmation, password recovery and private profiles to the responsive Home and Settings screens. The database enforces balanced journal entries. Wallets, transaction entry and offline access are still planned. Use synthetic data only.

[Sign in](tests/e2e/visual.spec.ts-snapshots/sign-in-1440-light-chromium-linux.png) · [Phone](tests/e2e/visual.spec.ts-snapshots/home-390-light-chromium-linux.png) · [Tablet](tests/e2e/visual.spec.ts-snapshots/home-820-light-chromium-linux.png) · [Desktop in dark mode](tests/e2e/visual.spec.ts-snapshots/home-1440-dark-chromium-linux.png)

## Hosted development on this Mac

Use the [hosted setup and verification guide](docs/HOSTED_SUPABASE.md) for the separate **money-tracker-dev** Free project. After the target is verified, configured and migrated with approval, run `nvm use`, `pnpm install --frozen-lockfile` and `pnpm dev:hosted`. Open [Money Tracker](http://127.0.0.1:5198). Keep the CLI signed in locally. The ignored `.env.hosted.local` contains only the verified project reference. No Docker is needed for this workflow. Cloudflare Pages configuration waits until after Phase 6.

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
