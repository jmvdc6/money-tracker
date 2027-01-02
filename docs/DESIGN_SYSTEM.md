# Stack design system

Stack centers the live available balance, a layered wallet deck and weekly cash flow. Its floating dock sits at the lower right on large screens and centers on phones. The header, dock and scrolling workspace have separate layout space. The [review gallery](design-review/index.html) preserves all three design directions.

## Foundations

| Role                     | Light             | Dark              |
| ------------------------ | ----------------- | ----------------- |
| Canvas / reading surface | #EEF1F3 / #F8FBFC | #141719 / #242D32 |
| Text / secondary         | #161F25 / #4A5862 | #F1F6F8 / #BBC8CF |
| Divider / input edge     | #CBD4DA / #76858E | #46545D / #81939E |
| Primary / on-primary     | #095C83 / #FFFFFF | #A6DDF4 / #142833 |
| Income / expense         | #095C83 / #93423A | #A6DDF4 / #FFB1A6 |
| Weekly spending bars     | #5B707E           | #ABBCC7           |

[app.css](../src/styles/app.css) holds the tokens and shared styles. Use native system typography with tabular finance figures, a prominent available balance with smaller cents, clear page titles, and 14 to 16 px body labels. Use 44 px minimum controls, pill-shaped action buttons, rounded fields and a consistent stroke weight for interface icons. Let long names and amounts expand naturally. Check reflow at 320 px, in landscape, and with enlarged type.

Use blur, low-opacity fills, edge reflections and shadow to express depth in the dock, wallet deck, sign-in, charts and dialogs. In light mode, use a translucent blue-gray fill over ambient light with a bright upper rim and darker lower edge. Use a lighter frost with a denser fill on reading surfaces. Use an opaque fallback where backdrop blur is unavailable. Reading surfaces and input boundaries need clear foreground contrast in both themes. Keep movement brief with a reduced-motion alternative. Draw layouts, icons and charts for this app using the restrained product palette.

## Components and financial behavior

- Use the shared brand, PageHeading, Button and DialogContent for the shell and feature routes. The dock preserves visible labels and focus. A single glass indicator slides to the active route and moves instantly with reduced motion. Tabs, wallet controls and dialogs support keyboard focus. Keep the safe-area dock clear of the scroll region.
- Use the wallet deck to browse active wallets and open their existing detail routes. Read its values through the owner-scoped Accounts query. Next sends the front card behind the stack as the rear layers advance. Previous reverses the handoff and the rear layers shift deeper. The selection pill slides between dots. Horizontal swipes change wallets while vertical gestures scroll the page. The deck keeps a stable height and switches instantly with reduced motion. The full Accounts list, balances, archived accounts and history remain available in Accounts.
- Keep the reporting-month trigger and Add transaction on one dashboard row at standard phone widths. The month picker contains the date field, previous and next controls, and an explicit apply action. Align page commands to the title center and keep button labels intact at normal text size. Use deliberate stacking for longer action groups or enlarged text.
- Separate today’s positions from the selected reporting period. The weekly bars group the same signed income and expense centavo amounts as the daily chart in days 1–7, 8–14, 15–21 and 22 through the end of the month. Preserve the signed daily cash movement plot, exact-value table and contributing-record drills. A zero baseline and exact labels distinguish direction without relying on color.
- Apply masking through the common Amount component. Masking also removes the plotted values, chart interactions and exact table from the rendered view. Settings retains the explicit System, Light and Dark choices, the session-only warning and the personal export confirmation.
- Use a clear single-column sign-in form with visible labels, autocomplete, inline errors and a password visibility control. Use the same field and command styles for wallet, classification and activity forms. Preserve confirmation steps for account archives, transaction reversals and data export.

## Review

Inspect the [browser captures](../tests/e2e/visual.spec.ts-snapshots) in both themes at phone, tablet and desktop widths. Verify keyboard focus, dialog return, native input reflow and chart privacy. Release acceptance includes physical-device and assistive-technology review.
