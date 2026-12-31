# Design system

Money Tracker uses system typography, quiet mineral surfaces and a deep green balance panel. Make the current financial position the strongest element on Home. Give each screen a clear title and keep the main action close to it. Show available actions and the information needed to use them.

Design references informed the balance hierarchy, surrounding whitespace and compact mobile rhythm. Money Tracker uses its own layouts, mark, theme and charts. [Benk Personal Banking](https://www.behance.net/gallery/245482667/Benk-Personal-Banking-Dashboard-UI-Design), [FinSight](https://www.behance.net/gallery/235251867/FinSight-Fintech-Dashboard-UIUX-Case-Study), [Fintech Mobile App](https://www.behance.net/gallery/245454579/Fintech-Mobile-App-UIUX-Design-Dark-Theme-iOS)

## Foundations

| Role                       | Light                       | Dark                        |
| -------------------------- | --------------------------- | --------------------------- |
| Canvas / panel             | #EEF0EC / #FAFBF8           | #131916 / #1C2521           |
| Text / secondary           | #192720 / #52615A           | #EEF5EF / #AFC0B5           |
| Divider / input edge       | #D3DAD3 / #809187           | #38483F / #768E80           |
| Primary / on-primary       | #245847 / #FFFFFF           | #A5D8BB / #192C22           |
| Balance / text / secondary | #19372E / #F4FBF5 / #C0D5C8 | #29463A / #F1FAF4 / #C3D9CD |
| Income / expense           | #246447 / #9C463B           | #A1D8B4 / #F3AD9E           |
| Warning                    | #80551B                     | #ECCC8F                     |

Use [app.css](../src/styles/app.css) for the semantic tokens and shared layout classes. Use 11 px control and 20 px panel corners, a 44 px minimum for ordinary controls, 16 px body and control text, and 14 px metadata. Distinguish numeric hierarchy with tabular figures, weight and spacing. Apply translucent surfaces to navigation, authentication and dialogs. Match the solid fallback color and keep reading surfaces opaque. Respect reduced motion and preserve a visible focus ring.

## Components

- Use PageHeading, Button, DialogContent and the shared panel, field, segmented control and list row styles. Primary buttons carry the main action. Secondary actions use outline or ghost styling. Keep labels visible and associate error messages with their fields.
- Navigation uses a floating bottom bar on phones, a rail from 48 rem and an expandable sidebar from 64 rem. Reserve safe-area and bottom-bar space. Inner layouts use container queries. Let long user labels and unusually large amounts reflow without truncation.
- Home separates current balances from the selected month. Drill-downs reveal contributing records. The signed daily chart uses integer amounts from the report, proportional bars with a visible zero line, and exact readouts on hover, click and keyboard focus. Day controls, arrow keys, Home and End move through dates. The exact data table remains available. Masking removes the chart, interaction targets and table from the rendered page.
- Wallet and transaction details use the same balance surface. Ledger rows pair readable dates and status with right-aligned monetary amounts. Keep archive, restore and reversal confirmations explicit. Preserve classification history and owner-controlled export.
- Authentication uses a compact centered card with visible labels, password-manager autocomplete and a named password visibility control. Dialogs keep Radix focus containment and return, Escape handling, and an accessible title and description. They use a compact sheet on phones and center on larger screens.
- Theme selection initially follows the OS. The saved preference is applied before React mounts. The Settings radio group provides an icon, label, selected border and check mark.

## Verification

Review [visual baselines](../tests/e2e/visual.spec.ts-snapshots) at 390×844, 820×1180 and 1440×900. The screenshot tests fix the Linux font, locale and time zone, and freeze dates where shown. Browser checks cover 320 px reflow, landscape navigation, 200% text and keyboard chart interaction. Test real-device behavior and assistive technology before release.
