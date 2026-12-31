# Design system

Use native system typography and a single restrained teal accent. Typography, whitespace and rules establish hierarchy. Reserve overlay elevation for temporary controls. Use [app.css](../src/styles/app.css) for semantic Tailwind aliases and CSS variables. The compiled UI is the reference for the current shell. The [planned screens](planning/experience.md) show future features.

## Current components

- On Home, label current balances as Today and show the selected month above period totals. Give the main figures clear interactive targets for drill-down. Charts use signed bars plus exact daily amounts and remain hidden while masking is active.

- Classification uses expense and income filters, a search field, explicit usage counts and indented subcategory rows. The inline form focuses its name field and shows a matching name before submission. Use clear edit, archive and restore controls. Keep active and archived labels discoverable separately.

- Accounts uses active and archived links and named groups. Keep the balance aligned to the right with a visible minus sign for debt. Detail shows the position and inclusion rule. History pairs each signed movement with its running balance and date. Forms preview the signed opening effect. Require explicit archive and restore confirmation and explain any disabled archive button.

- Account screens use a single form up to 25 rem wide, with the wallet illustration alongside on desktop. Use visible labels, password-manager autocomplete, a show/hide control, associated inline validation and announced status messages. Keep remember-device unchecked. Provide recovery links for expired emails and a visible retry or sign-out path when profile verification fails.

- Use the local shadcn-style Button for primary, ghost and link-as-button treatments. The `cn` helper merges conditional classes. Radix Dialog supplies focus containment, Escape handling, title, description and focus return. Present it as a bottom sheet below tablet width and a centered dialog above.
- Use the controlled Radix radio group for one-of-many choices. Show the selected label and check along with the border. Provide the storage warning inline with a status role.
- Home uses a decorative wallet illustration and displays no fictional account values. The Manila date follows the current day. Currency and time zone are read-only defaults at this phase.
- Phones use bottom navigation, tablets a rail and desktops an expandable sidebar. Show only enabled destinations. Reserve space for safe areas and the bottom bar. Use container queries for inner layouts so large text can stack horizontally arranged items. Give every icon-only control an accessible name.
- The system preference is the initial setting. Follow OS changes unless the user explicitly chooses light or dark. Render the saved mode before React mounts.

## Tokens

| Role                 | Light             | Dark              |
| -------------------- | ----------------- | ----------------- |
| Canvas / surface     | #F7F8F6 / #FFFFFF | #101412 / #181E1B |
| Text / secondary     | #16221D / #536159 | #F1F6F2 / #ACBBB2 |
| Separator            | #DFE5E0           | #34413A           |
| Primary / on-primary | #09665C / white   | #76D9C8 / #101412 |
| Income / expense     | #17653B / #AB3931 | #85D5A4 / #FFABA2 |
| Warning              | #825000           | #F2C778           |

Use a 4 px scale, 10 px control and 16 px panel corners, 24 px sheet corners and a minimum 44 px target. Body type is 16/24 with 14/20 metadata, 20 px section headings and 26/32 page headings. Use tabular figures. At 48 rem move from the bottom bar to a rail, at 64 rem enable the 224 px sidebar with a 72 px collapsed state. Content width caps at 1280 px. Disable nonessential animation with reduced motion.

## Verification

Check WCAG 2.2 AA contrast, keyboard focus, status announcements, 320 px and landscape reflow, enlarged text, safe areas and both themes. Review [visual baselines](../tests/e2e/visual.spec.ts-snapshots) at 390×844, 820×1180 and 1440×900. The visual test fixes date, locale, time zone and Linux font. Runtime uses the system font. Test real device behavior and assistive technology before release.
