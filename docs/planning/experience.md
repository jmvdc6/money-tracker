# Product map and experience

[Development plan](../../DEVELOPMENT_PLAN.md) · Mobile first · Default locale en-PH

Start with a single prominent available balance. Put the two most common actions, checking a purchase and adding one, within one tap. Use page sections, alignment and whitespace to separate information. Reserve elevated surfaces for temporary actions.

## Wireframes

The three boards show the same [sample ledger](ledger.md#acceptance-fixture) with savings included in the available amount. Values are illustrative. The draft has no effect until saved. The overview is the Phase 6 MVP.

[![Phone home and entry sheet](phone.svg)](phone.svg)

[![Tablet overview and selected transaction in split view](tablet.svg)](tablet.svg)

[![Desktop overview, account summary and transaction dialog](desktop.svg)](desktop.svg)

## Navigation and screen specifications

These route tables are the sitemap. Paths with `:id` or another parameter use opaque IDs. Object access is always checked server-side. A deep-linked form opens as a full page if no parent view exists. Closing an overlay returns to its opener and restores filters, scroll and focus. Back dismisses the top overlay first. Confirm discarding a changed draft. Hide links and routes until their phase is available.

- **Phone** — Home, Activity, central Add, Accounts and More. More groups planning, reports, data and preferences. The bar stays above the bottom safe area and yields to the keyboard.
- **Tablet** — Vertical rail when space allows. Keep the bottom bar in narrow split-screen mode. Use list plus detail for accounts, bills and activity. Never force two panes below their content width.
- **Desktop** — Collapsible sidebar with Home, Activity, Accounts, planning links, Reports and Settings. Persistent Add transaction action. More remains addressable as a directory. Keyboard shortcuts have visible equivalents.

### Identity and global states

| Route | First view and actions | Behavior and failure recovery |
| --- | --- | --- |
| `/` | Restore session, then route to Home, onboarding or sign-in. | Neutral skeleton until identity resolves. Never flash prior balances. |
| `/sign-in` | Email, password, show password, remember this device, recovery and registration. | Support password managers and paste. Generic credential error, visible retry limits and offline status. |
| `/register` | Email, password requirements, confirmation and submit. | Explain verification, offer resend with cooldown and change address. |
| `/verify`, `/auth/callback` | Pending verification, then exchange approved callback. | Handle expired and previously used links. Remove callback material from history. Offer safe retry. |
| `/forgot-password`, `/reset-password` | Email request, neutral confirmation, then verified recovery session and new password. | Use the same response for unknown accounts. Invalid links return to request. Reauthenticate after reset. |
| `/welcome` | Confirm currency and zone, choose first wallet and opening amount. | Explain currency lock. Allow a zero opening and a skip to empty Home. |
| `/more` | Searchable links grouped by Plan, Insights, Data and Settings. | Mark pending offline work once available. Avoid dead destinations. |
| `/offline`, `/unlock`, unmatched routes | Connection state, optional local unlock, stale timestamp or unavailable page. | Retry, clear local copy, or return home. Treat absent and inaccessible records identically. |

### Daily money

| Route | First view and actions | Behavior and failure recovery |
| --- | --- | --- |
| `/home` | Available balance with eye toggle and month picker. Assets, debt and net worth below. Income, spending, cash movement, breakdown and recent entries follow. | Balance is current and labeled “Today”. Month changes only period sections. Tap a figure for its exact contributing data. Add budget, goal and upcoming bill summaries only when configured. Empty account list leads to first wallet. |
| `/accounts` | Group liquid, savings, investments and debt. Show amount, type, archived filter and Add. | Sorting stays stable across refresh. Show overdraft and card credit explicitly. |
| `/accounts/new`, `/accounts/:id/edit` | Name, type, custom class, opening date and balance or amount owed, availability switch. | Preview opening effect. Route later balance corrections to a recorded adjustment. Explain fixed class after first use. |
| `/accounts/:id`, `/accounts/:id/history` | Current amount, history line, range, filtered activity, transfer and menu. | Explain blocked archive with links to remaining funds or schedules. Confirm archive or restore. Historical zeroes remain visible. |
| `/transactions` | Date-grouped list with search, filter count, sort and daily subtotal. | Filter by date, account, type, category, tags and amount. Show active chips, clear all, cursor paging and matched count. Use compact rows on phones and keyboard-sortable columns on desktop. |
| `/transactions/new` | Expense by default, income or transfer switch, large amount, account, category and date. | Focus amount on explicit Add. Prefill today and last valid wallet. Recent category chips, inline create and optional notes/tags. Show keyboard-safe Save. Transfer replaces category with destination and optional fee. |
| `/transactions/new/split`, `/transactions/:id/edit/split` | Total, allocations by category, add line and assign remainder. | Announce remaining centavos. Prevent zero lines and saving a mismatch. Keep parent draft in memory. |
| `/transactions/:id`, `/transactions/:id/history` | Amount, date, source, destination, allocations, linked credits and revision timeline. | Show before/after amounts. Edit, return, reimburse or void where allowed. Confirm void with projected balance effect. |
| `/transactions/:id/edit`, `/transactions/:id/refund` | Current revision or remaining refundable lines, credit mode, receiving wallet and date. | Show difference before saving. Preserve input on stale version and offer reload. Explain when a linked record must be resolved. |
| `/settings/categories`, `/settings/categories/new`, `/settings/categories/:id` | Income/expense tabs, nested rows, label, optional icon and parent. | Search, reorder, archive or restore. Reject cycles. Keep old categories on historical entries. |
| `/settings/tags`, `/settings/tags/:id` | Searchable tag list, quick create, rename and archive. | Suggest existing normalized matches. Show usage before changing. |

**Entry target** — From Home, tap Add, type the amount, choose a recent category and tap Save. Target three taps plus numeric input with a valid default wallet. Show a brief saved message with View. A disabled action always has a visible reason. On a timeout offer status recovery without submitting a second payment.

### Planning and credit

| Route | First view and actions | Behavior and failure recovery |
| --- | --- | --- |
| `/budgets`, `/budgets/:id` | Period switcher, remaining amount, meters, threshold warning, history and included lines. | Show overspend as an amount. Past limits stay visible. Add first limit from an empty period. |
| `/budgets/new`, `/budgets/:id/edit` | Monthly/custom range, categories, amount and warning threshold. | Explain overlapping scopes and offer next-period changes. |
| `/goals`, `/goals/:id` | Target, funded amount, due date, needed per month, activity and release action. | Flag missed dates and insufficient reserved funds. Celebrate completion with text. |
| `/goals/new`, `/goals/:id/edit`, `/goals/:id/fund` | Name, target, optional date, linked wallet, reserve/release or move money. | Clearly distinguish a reservation from an actual transfer. Preview both affected balances. |
| `/bills`, `/bills/:id` | Due, overdue and paid groups, subscriptions filter, next dates and occurrence history. | Mark paid, match transaction, skip or edit. Confirm future-only schedule changes. |
| `/recurring`, `/recurring/new`, `/recurring/:id/edit` | Templates for expenses, income and transfers. Bill flag, frequency, interval, day rule, start/end and posting choice. | Preview next three local dates including exceptions. Pause or end without erasing paid items. |
| `/bills/:id/occurrences/:occurrenceId` | Amount, due vs actual date, source and payment status. | Prevent repeat payment while checking status. Link to matched entry or reopen for review. |
| `/debts`, `/debts/:id`, `/debts/:id/terms` | Cards and loans, amount owed, available credit, utilization, limit, cycle and repayment schedule. | Create from liability wallet. Distinguish current balance from statement due. Edit terms prospectively. |
| `/debts/:id/statements/:statementId`, `/debts/:id/pay` | Statement lines, minimum, due date, paid amount and funding account. | Offer custom or remaining amount. Preview principal and fees. Warn on overpayment. |
| `/debts/:id/installments/new`, `/debts/:id/installments/:planId` | Link purchase or loan, principal, count, first date, interest, installment preview and payment timeline. | Require exact principal reconciliation. Match an existing purchase to prevent duplicates. |

### Reports, data and settings

| Route | First view and actions | Behavior and failure recovery |
| --- | --- | --- |
| `/reports`, `/reports/:metric` | Overview then income-expense bars, cash flow area, category donut, net worth and wallet trend lines. | Month/year/custom range, previous-period toggle, account scope, accessible table and drill-down. Explain missing comparisons. Show negative category totals in a signed table instead of invalid slices. |
| `/data/import`, `/data/import/review`, `/data/import/:batchId` | Select local CSV, map headers, currency and date pattern, preview row errors, conflicts and totals. | Explicit commit. Separate invalid from duplicate rows. Report saved count and link to batch history. Warn before leaving preview. |
| `/data/export` | Scope, dates, file type, privacy warning and download. | MVP basic owner-only JSON. Later add complete archive, CSV and editable Excel workbook. Include generation time and row counts. Retry failed downloads without persisting data. |
| `/settings`, `/settings/appearance`, `/settings/regional` | Theme preview, system mode, locale, currency, time zone and sample formats. | Explain locked currency and prospective date effects. Preserve keyboard focus after theme changes. |
| `/settings/privacy`, `/settings/offline` | Hide amounts, remember session, device storage, last sync, queued state if enabled, clear copy and install instructions. | Warn before clearing unsynced work. Offer manual refresh, update later and a device-specific install path. |
| `/settings/account` | Email, password change, session sign-out, export and account deletion request. | Require fresh authentication for sensitive actions. Explain impact and support explicit cancellation. Privileged erasure stays outside the browser and requires explicit approval. |

## Responsive design contract

| Token or rule | Proposed values |
| --- | --- |
| Color roles, light / dark | Canvas #F7F8F6 / #101412, surface #FFFFFF / #181E1B, text #16221D / #F1F6F2, secondary #536159 / #ACBBB2, separator #DFE5E0 / #34413A. |
| Actions and status, light / dark | Accent #09665C / #76D9C8, income #17653B / #85D5A4, expense #AB3931 / #FFABA2, warning #825000 / #F2C778. White text on light-mode accent and dark ink on dark-mode accent. Verify contrast in both themes. |
| Typography | Native system sans. Balance 34/40 semibold, page title 26/32, section 19/24, body and inputs 16/24, secondary 14/20, captions 12/16. Tabular numerals, right-aligned amounts. Respect text scaling. |
| Geometry | 4 px base, 8/12/16/24/32/48 spacing. Corners 10 controls, 16 panels and 24 sheet tops. Hairlines within lists. Shadow only on overlays. 44 × 44 CSS px minimum interactive target. |
| Responsive widths | Under 768 px single column with 16 px gutters. 768–1023 px rail and 24 px gutters, detail pane only when readable. From 1024 px a 224 px sidebar collapsible to 72 px, 32 px gutters, main content capped at 1280 px. Reflow based on actual space and zoom. |
| Motion | 140–200 ms fades and short transitions. Reduced motion removes nonessential transitions and chart animation. Theme starts at system preference and supports explicit overrides. |

Use viewport-fit cover, safe-area insets and dynamic viewport units. Scroll form content inside a height-limited sheet. Keep focused fields and primary action visible with the keyboard up. Never disable zoom. Test 320 px, landscape, split-screen, long labels, very large amounts and 200% zoom. Stack values on a new line before clipping. Transform dense tables into labeled rows on small screens. Keep page width contained.

### Reuse and accessibility

The proposed text, secondary, accent, income, expense and warning colors were checked against the light canvas and dark surface using WCAG relative luminance. Minimum ratios were 5.86:1 and 8.47:1 respectively. Recheck rendered states, focus rings, chart marks, disabled states and overlays during implementation.

- Compose Radix focus-managed Dialog for bottom sheets on mobile and centered dialogs on desktop. Share form content. A labelled close button, Escape, return focus and visible error summary accompany touch gestures. Maintain a keyboard path for every action.
- Standardize MoneyText, AmountInput, AccountPicker, CategoryPicker, PeriodPicker, ActivityRow, SummaryMetric, ProgressMeter, ConfirmAction and StatusNotice. Every data area defines skeleton, first use, no matches, recoverable error, stale and ready states. Reserve height to avoid layout shift.
- Hide values in accessible names, previews, charts and tooltips when privacy mode is on. Keep the toggle name and state readable. Explain that display masking cannot protect a compromised device.
- Use shadcn ChartContainer with responsive Recharts, explicit plot height, keyboard and tap selection, non-color labels, local currency tooltips, concise textual takeaway and equivalent table. Limit donut to four largest positive categories plus Other. Start bar scales at zero and label negative flows. Avoid misleading interpolation over missing data. Progress uses semantic HTML and Tailwind.
- Aim for [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Verify 4.5:1 body contrast, 3:1 large text and meaningful graphics, visible focus, skip link, logical headings and live status announcements. Manually test VoiceOver and TalkBack. Recheck generated shadcn controls after customization.
