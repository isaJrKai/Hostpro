# HostPro Design System
## Direction
Burgundy & Champagne — Balanced. A composed hospitality identity: confident oxblood for decisive actions, warm champagne for the canvas, stone for structure, charcoal for readable content, and restrained antique brass for secondary emphasis.

## Foundations
| Token | Value | Use |
|---|---|---|
| Oxblood | #70283D | Primary actions, active navigation, selected states |
| Deep oxblood | #552031 | Hover and pressed states |
| Soft rose | #F2E8E9 | Selected chips, subtle active surfaces |
| Champagne | #F7F4EF | Main application canvas |
| Warm white | #FFFCF8 | Cards, dialogs, input surfaces |
| Stone | #E3D8D2 | Borders, dividers, quiet structure |
| Charcoal | #30272A | Primary text and headings |
| Muted plum-grey | #71666A | Secondary text |
| Antique brass | #A8875B | Rare premium/detail accent |

## Typography
- Source Sans 3 remains the functional interface face: readable, neutral, and practical.
- Headings use restrained weight (600), compact tracking, and clear scale steps; avoid display-font theatrics.
- Use Georgia only as an optional editorial accent, never for dense interface labels or operational data.
- Use tabular numerals for prices, dates, counts, and booking references.

## Surfaces and layout
- Champagne canvas; warm-white content surfaces; 1px stone borders.
- 10–12px radii for primary cards and controls; avoid excessive rounding.
- Shadows are reserved for elevated overlays and booking dialogs, not every card.
- Use generous whitespace and consistent max-widths; keep booking controls grouped as one task.
- Use solid fills, no gradients or glassmorphism as a default surface.

## Interaction
- Oxblood is the only primary-action colour; deep oxblood on hover.
- Soft rose marks selected destination chips, active filters, and current navigation.
- Brass is a supporting accent only, never a primary CTA or body text.
- Focus indicators use a visible 2px outline with offset; errors use a distinct red family and text, not colour alone.
- Disabled controls reduce contrast and interaction, but remain legible.

## Product application
- Guest discovery: warm neutral canvas, quiet header, prominent search surface, oxblood search action.
- Search results: clear availability, property identity, price hierarchy, and room-selection action.
- Booking: calm summary panel, readable form fields, unambiguous total, and direct-property payment disclosure.
- Business operations: semantic shadcn tokens carry the same palette through navigation, forms, dialogs, tables, dashboards, and staff workspaces.
- Guest ordering: keep venue content neutral and reserve oxblood for key actions and selected categories.

## Accessibility
- Maintain strong text contrast; never use brass for small text on champagne.
- Pair status colour with labels/icons.
- Preserve visible keyboard focus and reduced-motion preferences.
- Respect light/dark theme tokens; the default product theme remains light.
