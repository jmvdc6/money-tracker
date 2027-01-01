# Phase 6.1 design review

Open [the rendered gallery](index.html). It links to interactive light and dark prototypes and actual desktop, tablet and phone captures. The prototypes use local files, native browser controls and synthetic PHP transactions. Open the HTML in a browser, or serve this directory only from a local address.

```sh
python3 -m http.server 5201 --bind 127.0.0.1 --directory docs/design-review
```

## Three directions

| Prototype | Main layout                                                                                                                                     | Glass and accent                                             |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Lens      | One large balance and daily timeline with monthly figures in an inset. The dock floats centered at the bottom.                                  | Smoked glass, cool neutral surfaces and a periwinkle accent. |
| Folio     | An editorial statement with an open balance column, a copper category chart and a top floating dock that moves to the bottom at smaller widths. | Frosted ivory or charcoal glass with warm copper.            |
| Stack     | An interactive layered wallet deck beside paired weekly cash-flow bars. The dock sits at the lower right on larger screens.                     | Reflective slate glass with a glacier-blue accent.           |

Try the month selector, theme switch, amount visibility toggle, chart and floating navigation. The sample transaction form demonstrates fields and feedback. Exact sample figures reconcile across the views. January opens at ₱87,690.00, receives ₱86,400.00 and spends ₱45,612.65, leaving ₱128,477.35 in liquid wallets. A separate card liability of ₱8,450.00 gives ₱120,027.35 in net worth.

## Browser verification

Chrome rendered all 18 captures and checked both themes at 320, 390, 667, 820, 1024 and 1440 px. The navigation clears the scroll region at those sizes. The tests also exercised chart selection, keyboard controls, wallet switching, amount masking, the sample entry form and navigation. Both months reconcile across the wallet and chart views.

## Design references

- Use strong balance typography and precise grouping as lenses for the review. [Mobile Finance App on Behance](https://www.behance.net/gallery/188133419/Mobile-Finance-App), [VaultPay on Behance](https://www.behance.net/gallery/249917833/VaultPay-Fintech-Mobile-App-UI)
- Study depth, tinted edges and the effect of restraint on a glass surface. [Liquid Glass Finance App UI on Dribbble](https://dribbble.com/shots/26311141-Liquid-Glass-Finance-App-UI), [Zenvest on Dribbble](https://dribbble.com/shots/27389464-Zenvest-Fintech-Banking-App-Design)
- Money Tracker’s layouts, drawn icons, charts and glass treatments were created for this comparison.

The owner selected Stack for Phase 6.1. The [application design system](../DESIGN_SYSTEM.md) records the approved direction. This gallery preserves the three prototypes for comparison.
