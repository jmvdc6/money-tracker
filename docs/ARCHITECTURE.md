# Architecture

## Current implementation

The application is a client-rendered React SPA. Vite builds static files into dist. Supabase provides Auth, PostgreSQL and the Data API. Manual integration uses a [dedicated hosted development project](HOSTED_SUPABASE.md). Automated integration uses an isolated local stack with Mailpit. No private API key, external assets or service worker are required.

- `scripts/target.ts` validates the configured endpoint before startup. In hosted mode Vite reads a project reference from an ignored file, verifies the reference, organization, name and status via the signed-in CLI and derives the HTTPS URL. Only that URL and a publishable key reach the app. CI, previews and production builds reject hosted mode. Browser session and email verifier keys are scoped by hosted hostname or local port.

- `src/main.tsx` initializes the system-theme listener before rendering, then mounts Strict Mode and BrowserRouter. The hot-reload cleanup removes the subscription.
- `src/features/auth` owns TanStack Form inputs, Zod validation and the Supabase adapter. Public routes include `/sign-in`, `/register`, `/verify` and `/forgot-password`. A separate client handles PKCE links at `/auth/callback`. The app strips the query before rendering and allows `/reset-password` only after a recovery event. The verifier is shared across tabs of the same origin. Recovery credentials stay in memory. Confirmation and password changes lead back to sign-in.
- `src/app/root.tsx` waits for session resolution and a successful owner profile query before loading the workspace. The SDK uses session storage by default or local storage with explicit remember-device consent. Auth events trigger a fresh read from the current storage. Each owner gets a separate Query client. Switching identities or signing out unmounts the private tree and clears its cache. Mutations default to no automatic retries.
- `src/app/app.tsx` owns private route focus and title updates, responsive navigation and ephemeral desktop collapse state. Settings includes sign-out. A failed server logout clears local state and displays a warning. Existing access tokens can remain valid until expiry.
- `/` redirects to `/home`. `/settings` redirects to `/settings/appearance`. Unknown paths present a safe link home. Future routes remain unavailable.
- `src/features/home` renders the regional defaults, Manila calendar date and informational dialog. `src/features/settings` owns the appearance store. Zustand only stores the local mode and storage warning. The browser key `money-tracker.theme` accepts system, light or dark. Invalid values fall back to system. Storage failures leave the controls usable.
- `src/components/ui` owns reusable, locally maintained shadcn-style primitives. `src/lib/utils.ts` merges Tailwind class variants. `src/styles/app.css` is the token source. The Vite alias `@/` points to src and matches the TypeScript configuration.
- Vitest and React Testing Library exercise pure logic and integrated routes. Playwright runs on production output. See [verification instructions](../README.md#verify-changes).

## Accounts

The lazy `src/features/accounts` route handles the active and archived lists, creation, detail, editing, corrections and history. Its store wraps the typed Supabase API and validates RPC responses with Zod. Query keys contain the signed-in owner and wallet ID. The component retains an operation UUID for identical retries while mounted. Editing a wallet includes the loaded version. Confirmed changes invalidate the owner's wallet queries. Recheck history after reconnecting if a response was lost before navigating away.

Lists and history come from database projections. All monetary values cross the API as signed centavo strings. The client parses decimal inputs exactly, previews amounts and formats bigint values. PostgreSQL alone derives wallet balances, including backdated activity. The history list currently loads all wallet entries and filters dates in memory. Add cursor pagination before high-volume transaction entry.

## Classification

Lazy routes under Settings share an owner-scoped label query. Users can add a label inline, edit it by URL and confirm archive or restore in the shared dialog. TanStack Form validates names and order. The adapter validates the Supabase response and invalidates the label cache after a confirmed mutation. Commands retain the operation ID while retrying identical input.

The database assigns defaults to each profile. Labels have stable IDs. A category can have one level of children of the same kind. Journal-side tables store immutable snapshots of category names, group names and tags. The Phase 5 posting command will write those snapshots in the same transaction as the journal and will preserve historical snapshots on reversals.

## Transactions

The Activity routes use a typed data adapter for filtered lists, transaction details and guarded mutations. Amount arithmetic uses centavos with bigint. Entry adopts the last successful wallet in the current session and supports inline categories and splits. A rejected stale edit keeps its draft until the user reloads the revision.

Every write uses a stable operation ID for same-input retries while the editor is open. Successful commands invalidate the owner's activity, wallet and label queries. Refocusing a visible tab refreshes server balances. The browser does not add amounts to wallet state optimistically. Dashboard totals remain part of Phase 6.

## Overview and privacy

Home keeps today's positions distinct from the month selector. All amounts, chart rows and drill records come from the database. The presentation scales bigint values into bounded chart coordinates and provides a table of exact daily amounts. Wallet and activity commands invalidate the overview queries. The originating journal records remain authoritative.

Settings stores only the display masking flag on the device. Structured amounts are hidden across Home, Accounts and Activity. Chart shapes and tooltips are removed while masked. Forms that expose saved amounts ask the user to show them. Personal data download fetches the owner's authorized JSON on demand, uses a temporary browser object URL and releases it afterward.

## Budgets

The lazy Budgets routes share the Stack fields, panels and amount masking. Settings links to the budget list and Home shows progress for current periods. The owner-scoped Query cache refreshes after budget or activity writes. The budget adapter handles a missing RPC so the released frontend works with the existing hosted schema until migration approval.

PostgreSQL snapshots the selected scope per period, serializes changes with the owner’s classification lock and appends limit revisions. Reading a budget uses the same signed posting projection as the overview. The adapter keeps monetary values as centavo strings and the interface bounds the progress bar while displaying signed amounts and actual usage. A contributing line links to its posting revision.

## Extension rules

Create one feature folder per accepted vertical slice. Keep route components focused on composition. Add feature-local validation, data access, view models and tests as needed. Share domain rules for money and periods only after their first use. Keep transport and database types behind typed adapters.

Scope all Query keys by user, filters and cursor. Cancel work, clear caches and reject stale responses at identity changes. Avoid persisting private queries. Use TanStack Form and Zod for user input with independent server validation. Submit one idempotent command per operation, then refresh the affected summaries after confirmation. Never display uncommitted balances as final.

The [ledger contract](DATABASE.md) and [security and offline review](planning/assurance.md) apply when implementing those phases. Any hosting or data access requires the separate controls in [deployment](DEPLOYMENT.md).
