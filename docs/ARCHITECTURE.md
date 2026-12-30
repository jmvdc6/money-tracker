# Architecture

## Current implementation

The application is a client-rendered React SPA. Vite builds static files into dist. No API, prefetching of financial data, service worker, external assets or secrets are required.

- `src/main.tsx` initializes the system-theme listener before rendering, then mounts Strict Mode and BrowserRouter. The hot-reload cleanup removes the subscription.
- `src/app/app.tsx` owns one TanStack Query client per app, route focus and title updates, responsive navigation and ephemeral desktop collapse state. Mutations default to no automatic retries.
- `/` redirects to `/home`. `/settings` redirects to `/settings/appearance`. Unknown paths present a safe link home. Future routes remain unavailable.
- `src/features/home` renders the regional defaults, Manila calendar date and informational dialog. `src/features/settings` owns the appearance store. Zustand only stores the local mode and storage warning. The browser key `money-tracker.theme` accepts system, light or dark. Invalid values fall back to system. Storage failures leave the controls usable.
- `src/components/ui` owns reusable, locally maintained shadcn-style primitives. `src/lib/utils.ts` merges Tailwind class variants. `src/styles/app.css` is the token source. The Vite alias `@/` points to src and matches the TypeScript configuration.
- Vitest and React Testing Library exercise pure logic and integrated routes. Playwright runs on production output. See [verification instructions](../README.md#verify-changes).

## Extension rules

Create one feature folder per accepted vertical slice. Keep route components focused on composition. Add feature-local validation, data access, view models and tests as needed. Share domain rules for money and periods only after their first use. Keep transport and database types behind typed adapters.

When identity is introduced, resolve sessions before rendering private routes. Scope all Query keys by user, filters and cursor. Cancel work, clear caches and reject stale responses at identity changes. Avoid persisting private queries. Use TanStack Form and Zod for user input with independent server validation. Submit one idempotent command per operation, then refresh the affected summaries after confirmation. Never display uncommitted balances as final.

The [ledger contract](DATABASE.md) and [security and offline review](planning/assurance.md) apply when implementing those phases. Any hosting or data access requires the separate controls in [deployment](DEPLOYMENT.md).
