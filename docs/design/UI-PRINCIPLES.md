# UI principles (mobile first, applies to web)

The rules the mobile 1.0 screens follow, and the ones new web screens should follow.
They are implemented as primitives in `apps/mobile/src/ui.tsx`; using those
primitives is how a screen stays inside the rules. Tokens come from
`packages/design-tokens` (dark theme = the signed-in app).

## The rules

1. **Depth from tone, not borders.** Surfaces nest: page `bg` → card `surface` →
   control `surfaceRaised`. No outlines on cards, inputs or chips; a hairline divider
   only between rows inside one card.
2. **One focal point per viewport.** Generous space (4 px base: 8, 12, 16, 24, 32).
   Each screen has **one primary button**; everything else is ghost or a row.
3. **Type.** Two weights only (400 and 700). Headlines may be two-tone: a strong
   line and a soft line in `textMuted`. Small uppercase **eyebrow** labels name a
   section or the tab.
4. **Shape.** Cards radius 24, tiles 16, everything interactive is a **pill**
   (buttons, inputs, chips, tab bar). Icon buttons are circles.
5. **One accent.** Neutral base plus `accent`. The **primary CTA is inverted**: light
   pill (`text` colour) with dark label. The "now" item (next step, current selection)
   is an inverted card.
6. **Status is a tinted micro-badge** (ok, warn, bad, info, muted): tinted fill,
   coloured text, no border.
7. **Inputs are gray fills** (`surfaceRaised`), 48–56 high, label above, hint below.
8. **Navigation.** A **floating pill tab bar** with the active tab as an inverted pill;
   content scrolls clear of it (bottom clearance + safe area). Detail screens have a
   circular back button, the title centred, an optional circular action on the right.
9. **Filters are chips** in one horizontal row that bleeds off the screen edge; the
   selected chip is inverted.
10. **Cards share one anatomy:** eyebrow or badge → title → meta → body → action.
    Progress is a bar with a percentage; stats are tiles with oversized numerals.
11. **Empty states are designed:** say what is missing and give the next action.
12. **Motion:** press feedback scales to 0.97; nothing animates that the OS's reduced
    motion setting would object to.
13. **Touch targets ≥ 44 px**; buttons 52, chips 36, icon buttons 40 (with hit slop).
14. **Soft, diffuse shadows** only on floating things (the tab bar).

## Avoid

Heavy borders · a second accent colour · a third font weight · a flat bottom nav
flush with the screen edge · several equal primary buttons on one screen.

## Dark-theme mapping

| Role | Token |
|---|---|
| Page | `colors.bg` `#050810` |
| Card | `colors.surface` |
| Control / input / chip | `colors.surfaceRaised` |
| Primary CTA / selected / "now" | background `colors.text`, label `colors.bg` |
| Accent (links, focus) | `colors.accent` / `accentStrong` |
| Muted text | `colors.textMuted` |

## Where it lives

| Primitive (`ui.tsx`) | Rule |
|---|---|
| `Screen` | headers, safe areas, tab-bar clearance, pull to refresh |
| `Card tone="default|tinted|inverted"` | 1, 5, 10 (text inverts automatically inside `inverted`) |
| `Button tone="primary|ghost|danger"` | 2, 4, 5, 12 |
| `Field`, `Chips`, `Badge`, `Checkbox` | 6, 7, 9, 13 |
| `Headline`, `Eyebrow`, `Stat`, `Progress`, `Divider`, `Empty` | 3, 10, 11 |
| `TabBar` (`navigation.tsx`) | 8, 14 |
