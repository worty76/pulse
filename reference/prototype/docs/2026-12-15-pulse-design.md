# PULSE prototype: design (approved 2026-12-15)

## Intent
Personal execution app linking Goals, Habits and daily Check-ins. The user wants to see and feel the direction in a working high-fidelity prototype and possibly reuse it as the basis for a real build.

## Goals
- Six working screens: Today, Goals, Habits, History, Insights, Journal.
- Premium, art-directed look: graphite surfaces, acid lime (#C3F36B) used selectively, electric blue (#829BFF) secondary, Geist / Geist Mono, light and dark themes.
- Working interactions: check-off animation, quick-add, create habit/goal, date switching, detail views, numeric updates, command palette (Cmd+K), shortcuts, theme switch, localStorage persistence.
- Responsive: desktop sidebar, tablet, mobile bottom bar with checklist first.
- Consistent realistic data for Alex.

## Non-goals
Backend, auth, sync, Next.js project scaffolding.

## Anti-goals
Generic SaaS dashboard, card soup, gamification, neon, heavy gradients/glass, judgmental missed days.

## Approaches
A. Self-contained interactive page plus tokens/brand book in the Design System artifact. (chosen)
B. Real Next.js project as files. Matches the stack but cannot be shown here.

## Decisions
- One HTML page, React 18 pinned from CDN, hand-rolled SVG charts, localStorage state.
- Design System artifact holds tokens.json, README brand book, cover.

## Left to builder
Exact sample data values, chart details, motion timings.
