# Money Tracker

A mobile-first personal finance tracker for manual entry. The Phase 1 preview includes Home, device appearance settings, a responsive navigation shell and a preview information dialog. The regional defaults are PHP and Asia/Manila. No sign-in, financial data, backend or offline functionality is active yet.

[Phone](tests/e2e/visual.spec.ts-snapshots/home-390-light-chromium-linux.png) · [Tablet](tests/e2e/visual.spec.ts-snapshots/home-820-light-chromium-linux.png) · [Desktop in dark mode](tests/e2e/visual.spec.ts-snapshots/home-1440-dark-chromium-linux.png)

## Local setup

Use **Node 22.24.0** with bundled Corepack and **pnpm 11.29.1**. In a shell with nvm available, start at the repository root.

```sh
nvm install
nvm use
corepack enable pnpm
corepack pnpm@11.29.1 --version
node scripts/check-runtime.mjs
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. In each new terminal run `nvm use` before using pnpm. For machines without nvm select the exact Node release from [.node-version](.node-version) before enabling Corepack. No credentials, .env file or remote services are required.

## Verify changes

```sh
pnpm check:runtime
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:integration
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

| Symptom                                       | Action                                                                                                                                                                |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS dyld error before Node starts           | Run `nvm use` and `hash -r` first. Check `type -a node npm pnpm corepack`. A newer default Node fails on this workstation.                                            |
| Wrong package manager or shim                 | Re-enable Corepack under the pinned Node, check `pnpm --version`, then repeat the runtime guard. Keep signature checks enabled.                                       |
| Engine, peer or frozen lock failure           | Compare pins and `pnpm why <package>`. Resolve a compatible set and review an intentional lock update. Leave strict settings enabled.                                 |
| Native binding fails                          | Check architecture, OS support, optional packages and requested scripts. Install independently on each platform. Never transfer node_modules.                         |
| Missing browser or unexpected screenshot diff | Verify browser installation has finished, use the pinned Playwright release and Ubuntu 24.04 with Liberation Sans. Inspect test-results before updating any baseline. |
| Theme disappears on reload                    | Browser storage may be blocked. Appearance works in memory and shows a warning in that case.                                                                          |

## Project guide

Start with [AGENTS.md](AGENTS.md), [progress](docs/PROGRESS.md), [roadmap](docs/ROADMAP.md) and [decisions](docs/DECISIONS.md). Reference [architecture](docs/ARCHITECTURE.md), [design system](docs/DESIGN_SYSTEM.md), [database](docs/DATABASE.md) and [deployment](docs/DEPLOYMENT.md) as applicable. Work on one approved phase at a time.
