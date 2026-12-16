# PULSE logo

**Concept.** One pulse line, the same line the product uses as its brand mark, ending in a solid dot. The line is the effort; the dot is "now", today's check-in. It is drawn with a single round-capped stroke so it stays legible at small sizes and reads as a heartbeat, a graph and a signal at once.

## Files (`svg/` is the source of truth; `png/` are exports)

| File | Use |
| --- | --- |
| `pulse-mark-lime.svg` | Symbol on dark backgrounds |
| `pulse-mark-ink.svg` | Symbol on light or paper backgrounds (ink line, lime dot) |
| `pulse-mark-mono-dark.svg` / `-mono-white.svg` | One-colour print, stamps, embossing |
| `pulse-logo-horizontal-dark.svg` / `-light.svg` | Primary lockup (mark + wordmark) |
| `pulse-logo-horizontal-mono-dark.svg` / `-mono-white.svg` | One-colour lockups (for example on the lime slab) |
| `pulse-logo-stacked-dark.svg` / `-light.svg` | Square-ish spaces, social profile, covers |
| `pulse-app-icon-dark.svg` / `-lime.svg` | App icon, 1024 canvas, 228px corner radius |
| `favicon.svg` | Browser tab icon (heavier stroke for 16 to 32px) |

The wordmark is converted to outlines (Geist Mono SemiBold, tracked 0.22em), so no font is needed to display it.

## Colour
- Lime `#C3F36B` on graphite `#101214` (dark); ink `#1A1C1E` with lime `#9BCB2E` dot on paper `#F3F0EA` (light).
- On lime, use the one-colour ink version. Never put the lime mark on a light background: contrast is too low.

## Geometry
- Mark box is 64 x 64. Line: points (7,32) (17,32) (24,12) (36,52) (44,32) (50,32), stroke 5, round caps and joins. Dot: centre (58,32), radius 3.6.
- Clear space: at least the height of the "P" in the wordmark on all sides.
- Minimum sizes: mark 16px (use `favicon.svg` below 24px), horizontal lockup 96px wide.

## Do not
- Do not recolour the dot differently from the line on dark backgrounds, add gradients, glows or shadows, outline the mark, stretch it, or rotate it.
- Do not set the wordmark in another typeface or change its tracking.
