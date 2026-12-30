# Runtime and dependency review

[Development plan](../../DEVELOPMENT_PLAN.md) · Verified 30 December 2026 · All project configuration below is proposed.

## Local evidence

| Check | Finding |
| --- | --- |
| Host and repository | Apple silicon, macOS 13.2.1. Empty checkout. No existing manifests, lockfiles, CI, Pages config or application to preserve. |
| Shell default | nvm selects Node 26.3.0. Its binary fails before startup with a missing libc++ symbol and a macOS 13.5 target warning. npm 11.16.0 identified from its manifest. Node, npm, Corepack and the pnpm shim all fail under that PATH. |
| Alternate local tools | Node 24.16.0 and npm 11.13.0 report their versions under an isolated PATH. Corepack 0.35.0 supplies the pnpm shim. No cached pnpm distribution was available there. Other PATH entries lead to Node 14.19.0 and 16.14.2. Do not rely on shell ordering. |
| Candidate probe | Downloaded the official darwin-arm64 Node 22.24.0 archive to temporary storage, checked SHA-256 against the release list and executed its binary. It returned `v22.24.0`. Using this binary and Corepack 0.35.0 with a temporary cache, `pnpm@11.29.1 --version` returned `11.29.1`. Repeated offline with the Node 22 archive's bundled Corepack 0.37.0 and the same cached pnpm. It also returned `11.29.1`. No project installation, global switch or app initialization. |
| Other tooling | Supabase CLI, Docker and GitHub CLI were absent from PATH. GitHub CLI is optional. Test local database tooling on a supported Docker-compatible host ahead of Phase 2. |

### Why these pins

- [Node 22.24.0](https://nodejs.org/en/blog/release/v22.24.0) is LTS. [Node 22 platform targets](https://github.com/nodejs/node/blob/v22.x/BUILDING.md#platform-list) include macOS arm64 from 11, while [Node 24](https://github.com/nodejs/node/blob/v24.x/BUILDING.md#platform-list) targets 13.5 or newer. A working version command on Node 24 alone is insufficient. The host OS is old. Use synthetic data pending a supported, patched OS.
- [Node's release schedule](https://github.com/nodejs/Release/blob/main/schedule.json) ends 22 support on **30 April 2027**. Recheck patches before initialization and monthly. By March move all environments together to a tested, supported LTS on an updated machine or Linux. If implementation starts near or after EOL, reassess before pinning. Block releases on an unsupported runtime.
- [pnpm 11.29.1](https://github.com/pnpm/pnpm/releases/tag/v11.29.1) supports Node ≥22.13. Its JavaScript distribution worked on this Mac. Keep the tested release line while [pnpm 12](https://pnpm.io/installation) changes binary distribution. [pnpm 11 configuration](https://pnpm.io/blog/releases/11.0) governs this project.
- [Vite](https://vite.dev/guide/) accepts 22.12+. [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) documents Node 20+ for Node-based invocation. Its local stack also requires a compatible runtime. [Playwright](https://playwright.dev/docs/intro#system-requirements) supports current 22.x, but requires macOS 14+ or supported Linux/Windows. Use Ubuntu 24.04 CI for browser and visual checks. Device checks complement emulation.
- [Cloudflare Pages v3](https://developers.cloudflare.com/pages/configuration/build-image/) supports explicit Node and pnpm version overrides. Its defaults and `engines` detection cannot enforce parity. Verify actual versions in the first authorized build.

## Package matrix

Read exact [npm registry](https://registry.npmjs.org/) metadata for the 40 candidates below. Compared declared Node ranges to 22.24.0 and required peers plus selected optional peers to the proposed versions using semver. **40 passed this check**. No dependency tree was installed. Transitive requirements, advisories, platform binaries and behavior still need validation. Recheck later-phase packages when introduced.

| Purpose | Candidate pins | Why and when |
| --- | --- | --- |
| Package manager | pnpm 11.29.1 | Exact toolchain pin, never an app dependency. |
| Language and build | typescript 6.0.3, @types/node 22.19.15, vite 8.4.6, @vitejs/plugin-react 6.4.0 | React plugin requires Vite 8. TypeScript 7.1.2 failed the declared typescript-eslint range of ≥4.8.4 and <6.1.0. Stay on 6.0.3. |
| React | react and react-dom 19.3.1, @types/react 19.3.4, @types/react-dom 19.3.0, react-router 8.5.5 | Matched renderer. Router requires Node ≥22.22.0 and React ≥19.2.7. Use library routing with Vite. |
| UI | tailwindcss and @tailwindcss/vite 4.3.5, radix-ui 1.10.1, shadcn 4.24.1, lucide-react 1.96.0 | [shadcn Vite integration](https://ui.shadcn.com/docs/installation/vite). Pin CLI for generation only. Review generated source, package changes and styles. |
| Primitive helpers | clsx 2.1.1, tailwind-merge 3.7.3, class-variance-authority 0.7.1 | Only for generated components needing conditional classes, conflict resolution or typed variants. |
| State and contracts | zustand 5.1.1, @tanstack/react-query 5.109.0, @tanstack/react-form 1.33.6, zod 4.6.7, @tanstack/react-table 9.3.8 | Add forms with auth and table with transaction history. Verify v9 examples against the installed types. |
| Backend | @supabase/supabase-js 2.121.0, supabase 3.8.0 | Phase 2 client and local CLI. CLI is development tooling. Check pinned CLI binary installation and local container versions independently. |
| Charts | recharts 3.11.3, react-is 19.3.1 | Phase 6. [shadcn Chart](https://ui.shadcn.com/docs/components/chart) uses Recharts 3. Match react-is to React. |
| Offline | vite-plugin-pwa 2.0.0, workbox-build and workbox-window 7.4.1 | Phase 13. Vite 8 compatible. Include Workbox peers as required by the selected strategy. |
| Testing | vitest 5.1.2, jsdom 31.3.0, @testing-library/react 16.3.3, @testing-library/dom 10.4.2, @playwright/test 1.66.1 | jsdom supplies DOM to unit tests and DOM Testing Library satisfies RTL. Vitest accepts Vite 8. jsdom requires at least 22.22.2 on Node 22. |
| Quality | eslint 10.17.0, @eslint/js 10.0.1, typescript-eslint 8.79.0, eslint-plugin-react-hooks 7.1.1, prettier 3.10.3 | Flat config, typed linting and hook safety. Separate formatting check. |

For reproducibility, compare each `https://registry.npmjs.org/<package>/<version>` record including `engines`, `peerDependencies`, `peerDependenciesMeta` and deprecation flags. Key records include [typescript-eslint](https://registry.npmjs.org/typescript-eslint/8.79.0), [Router](https://registry.npmjs.org/react-router/8.5.5), [jsdom](https://registry.npmjs.org/jsdom/31.3.0), [Vite React](https://registry.npmjs.org/@vitejs%2fplugin-react/6.4.0) and [PWA](https://registry.npmjs.org/vite-plugin-pwa/2.0.0). Keep exact direct pins. Review security advisories before adoption. Avoid tag-based scaffolding. Defer CSV parsing and XLSX writing to Phase 12 with explicit maintenance, security, license and bundle review.

## Phase 1 runbook for README and automation

1. In a fresh shell use `nvm install 22.24.0`, `nvm use 22.24.0`, `hash -r`, `node -v` and `type -a node npm pnpm corepack`. Ensure the nvm bin path wins. Enable the Node-local Corepack shim with `corepack enable pnpm` and verify `corepack pnpm@11.29.1 --version`. Confirm the bundled Corepack fetches the same release with a fresh cache. Never disable signature checks.
2. Set both `.nvmrc` and `.node-version` to `22.24.0`. Set `packageManager` to `pnpm@11.29.1`, `engines.node` to `22.24.0`, `engines.pnpm` to `11.29.1` and mark the package private. In `pnpm-workspace.yaml` set `engineStrict` and `strictPeerDependencies` true, `autoInstallPeers` false and `pmOnFail` to `error`. Review each requested lifecycle script before listing it under `allowBuilds`. No blanket approvals.
3. Before installing, run a dependency-free Node check of both version files, manifest fields, actual versions and absence of npm, Yarn or other lockfiles. Run `pnpm view <package>@<version> engines peerDependencies peerDependenciesMeta` for additions. Prepare only the approved phase's manifest. Resolve with `pnpm install --lockfile-only --ignore-scripts` in isolation. Inspect the diff, peer warnings, packages, platform targets and advisories. Resolve conflicts by changing compatible versions together. Never use `--force`, `--legacy-peer-deps` or disable strict checks.
4. Commit `pnpm-lock.yaml` with the manifest as part of the approved workflow. Verify in a clean directory without existing modules and with a fresh store using [`pnpm install --frozen-lockfile`](https://pnpm.io/cli/install). Check `pnpm list --depth 0`, `pnpm audit`, run quality scripts and `pnpm build`. Reject unexpected file changes. Verify `pnpm dev` and direct route refresh via `pnpm preview`. Document `.env.local` setup from placeholder-only `.env.example` once Auth exists.
5. In GitHub Actions use read-only permissions, commit-SHA-pinned actions, Ubuntu 24.04, checkout, setup-node reading `.node-version`, pnpm/action-setup reading `packageManager`, then the same version guard **before** frozen install. Cache only the store keyed by OS, Node, pnpm and lock hash. Keep an uncached clean job at foundation and on runtime/lock changes. Run [quality checks](assurance.md#phase-gate) on PRs and main. Do not deploy from this workflow. Review upgrades as a single change with lock diff and repeat tests.
6. Troubleshoot in order. For a loader error switch Node before invoking a package manager. For a stale shim check PATH and re-enable only in the selected nvm version. For missing peers inspect the declared version and `pnpm why <package>`. For frozen drift reproduce on the pinned tools and regenerate only in a reviewed dependency change. For native errors compare OS, architecture, optional binaries and approved scripts. Do not copy node_modules between devices. For a host mismatch compare the first build log lines with both environments below.

## Pages settings after hosting approval

| Setting | Production and preview |
| --- | --- |
| Build system, root and output | v3, repository root, `dist` |
| Variables | `NODE_VERSION=22.24.0`, `PNPM_VERSION=11.29.1`, `SKIP_DEPENDENCY_INSTALL=1` |
| Build command | `node scripts/check-runtime.mjs && pnpm install --frozen-lockfile && pnpm build` |
| Public config | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` scoped per environment. Validate expected project reference. No server keys. |
| Branch control | Disable automatic production publishing. Keep previews disabled unless separately authorized and isolated. If no isolated free test backend exists, use local/CI fixtures. Never point untrusted builds to live data. |

Confirm both dashboards and build logs after any change. If the image does not supply the requested executable with automatic installs skipped, fail closed and test an explicit pinned Corepack invocation in an isolated build. Verify SPA deep links, callback URLs, HTTPS, cache headers and rollback artifacts before release. Pages is a target for static files only.
