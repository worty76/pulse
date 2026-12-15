# Interaction and motion

Motion is purposeful and short. Nothing loops except the status dot's slow ping while the day is live. All motion collapses to instant under `prefers-reduced-motion`.

## Easing and timing

One curve: `cubic-bezier(.2, .8, .2, 1)` (an ease-out with a soft landing).

| Interaction | Behavior | Duration |
| --- | --- | --- |
| Check an activity | Box fills lime and pops 0.8 to 1.14 to 1 while the tick draws on via stroke-dashoffset; row text dims and strikes through | 300 to 340ms |
| Measurable ring | Arc length animates to the new value; full value fills and shows a tick | 500ms |
| Progress meters and segments | Width or scaleX eases to the new value | 600 to 700ms |
| Screen change | New screen rises 8px and fades in | 380ms |
| Drawer | Slides 36px in from the right with a fade; mobile slides up as a sheet | 360ms |
| Modal and palette | Rise 10px and scale from .98 | 220 to 300ms |
| Theme switch | Background and text colors crossfade | 350ms |
| Hover | Background or border color only | 160 to 180ms |
| Press | Scale .97 on buttons, .88 on checks | immediate |

## Interactions that must work

Check off, add a habit (two-step with progressive disclosure), create a goal, change date (day strip, arrows, `[` and `]`), open activity details (drawer), update a numeric measurement (stepper), navigate between screens, switch theme, open the command palette.

## Keyboard

| Key | Action |
| --- | --- |
| `Cmd/Ctrl K` | Command palette: go to, create, jump day, switch theme, complete any of today's activities, open any habit or goal |
| `1` to `6` | Today, Goals, Habits, History, Insights, Journal |
| `N` | New activity on Today, habit on Habits, goal on Goals, entry in Journal |
| `[` and `]` | Previous and next day |
| `T` | Switch theme |
| `?` | Shortcut list |
| `Esc` | Close the drawer, modal or palette |
| Arrow keys | Move between days in the History calendar |

Shortcuts are ignored while typing in a field. Every icon-only button has an `aria-label`; checks are `role="checkbox"`; focus is a 2px blue ring.

## Persistence

All data lives in local storage under `pulse.v1` and falls back to the seed data if it is missing or corrupt. No account, no sync.
