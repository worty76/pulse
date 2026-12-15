# PULSE

A personal execution system. Goals say where you are going, habits are the repeatable actions that get you there, and daily check-ins record what you actually did.

> Your progress should be measured by what you actually do, not by how many productivity features you configure.

PULSE is a calm, technical, slightly futuristic desktop-first web app. It should feel like a piece of precise modern software that people open every morning because it is pleasant, and close a minute later because it stays out of the way.

## Content fundamentals

**Voice.** Quiet, plain and warm. Short sentences, present tense, no exclamation marks, no cheerleading. The product notices; it never scolds.

| Moment | Say | Never say |
| --- | --- | --- |
| Nothing done yet | "A clean slate." | "You haven't done anything!" |
| Past day with gaps | "3 of 8 were completed. Nothing here to fix, just to notice." | "You missed 5 tasks." |
| Rest day | "A day to rest. Rest counts, and it never lowers your consistency." | "No activity." |
| Behind pace | "Slightly behind" | "Off track", "Failing" |
| All done | "Day complete." | "Awesome job! 🎉" |

- Headlines are editorial and change with the day's state: "Your day, in motion.", "Past halfway.", "Day complete.", "Looking back at Sunday.".
- Greeting is by name and time of day, then the one useful fact: how many are left and what is next.
- Sentence case everywhere. Uppercase is only for mono labels.
- No emoji, no streak flames, no badges, no points.
- Dates are mono and uppercase in labels (`TUE 15 DEC 2026`), long-form in prose ("Tuesday, 15 December").
- Numbers carry their unit in a quiet suffix: `10 / 10`, `5 / 8`, `1,284 registrations`.

## Visual foundations

**Graphite and one acid note.** Dark is the primary theme: `bg` graphite, `bg2` and `bg3` as two steps of elevation, hairlines in `line`. Light is warm paper, not white: the same hierarchy on `bg` `#F3F0EA`.

**Acid lime is a signal, not a theme.** Use `lime` only for: a completed activity, an important progress indicator, the active navigation item and selected states. If more than a small fraction of a screen is lime, remove some. Electric `blue` is the secondary accent for things that point elsewhere or measure against a plan: the pace marker, goal links, "linked to" chips, trend lines, and the keyboard focus ring.

**Not everything is a card.** Daily activities are rows on hairlines. Goals are wide ruled rows. The overview is three columns divided by hairlines. Cards are reserved for the things that float: drawers, modals and the palette. Corners stay small (`r-sm` to `r-md`); the largest radius is `r-lg` and only on floating panels.

**Typography.** Geist for the interface, Geist Mono for anything technical.

- Oversized numerals (`numeral-xl`) for the day's figures, with a unit at about 42% size in `fg3`.
- Large editorial headlines (`display`) with tight tracking (-0.045em); one per screen.
- Compact uppercase mono labels (`label`, tracked 0.14em) for every eyebrow and section name.
- Mono for every date, time, count, streak and measurement (`data`), always with tabular numerals.
- Body text is Geist 15px; descriptions 13px in `fg2`.

**Density and rhythm.** Information is spaced on a 4px scale; page gutters are `space-8` on desktop. Important things are big and bright; secondary things are small and `fg2`. Rows are 56 to 64px tall. A section starts with a mono label, a hairline that runs to the edge, and a count.

**Missed days are quiet.** A missed day is a small `fg3` dot, never red. A rest or unscheduled day is a dashed dash. Partial days show a lime arc. Rest days never count against consistency.

**Charts.** Clean and purposeful: minimal bars, a single line with a soft lime area, a calendar heatmap in five lime levels, thin meters. No legends unless a color needs naming, no gridline clutter, no 3D, no meaningless metrics. Copy next to a chart is observational ("Thursdays are your steadiest day"), never pressuring.

## Iconography

Simple 24px line icons, 1.6px stroke, round caps and joins, `currentColor`, in the style of Lucide. Rail icons are 19px with a 9.5px mono label beneath. The brand mark is a single pulse line, `M2 14h5l3-8 5 16 3-8h8`, drawn in `lime-text`. Activity types have a glyph: binary (check), measurable (bars), observation (eye).

## Layout

- **Rail**: 76px compact vertical sidebar. Icon over mono label. Active item sits on `bg2` with a 2px lime marker on the outer edge. Bottom: command search, theme, settings, profile avatar.
- **Main**: centered column, max 1180px, `space-8` gutters. Headline, then content in whatever pattern fits the data: ruled rows, a master-detail split, a month grid with a side panel, a two-column editorial layout, a writing column.
- **Floating**: a 440px right drawer for activity details, centered modals for creating things, a top-centered command palette.
- **Tablet (up to 1040px)**: rail stays; overview collapses to two columns; master-detail stacks gently.
- **Mobile (up to 720px)**: no rail. A floating bottom bar with Today, Goals, Habits, History and More (Insights, Journal, Theme, Settings). The checklist is the home view and the overview shrinks to two figures. A lime floating "+" opens quick add. Drawers and modals become bottom sheets.

## Do and don't

- Do make completing an activity one tap. Do show progress instantly.
- Do keep first-run forms to a name and a type; reveal schedule, goal and description under "More options".
- Don't paint surfaces lime. Don't add decorative gradients, glass or glow, except the 12px glow on the active rail marker.
- Don't use red for anything about the user's behavior.
- Don't add a stat unless it changes what someone would do.
- Don't use rounded-card dashboards.
