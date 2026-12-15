# PULSE Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship an interactive, six-screen PULSE habit/goal prototype as one self-contained page, plus its tokens and brand book in the user's Design System artifact.

**Architecture:** Pure-logic modules (data, stats, store) are unit-tested with node. UI is React 18 (pinned CDN, no build step beyond a concat script) with hand-rolled SVG charts. State persists in localStorage under `pulse.v1`. `build.mjs` concatenates `src/` into `dist/index.html`.

**Tech Stack:** React 18.3.1 + ReactDOM (jsDelivr, pinned), Geist / Geist Mono (Google Fonts), node:test, plain CSS variables.

**Spec:** `docs/2026-12-15-pulse-design.md` and the user's original PULSE brief.

## Global Constraints

- Dark: bg `#101214`, surface `#191D21`, elevated `#23282E`, text `#E8EBEF`, muted `#929BA5`, accent lime `#C3F36B`, blue `#829BFF`.
- Lime only for completed, key progress, active and selected states. Never a fully green UI.
- Fonts: Geist for UI, Geist Mono for dates, times and measurements.
- Light theme with warm neutral surfaces; theme persists.
- Sidebar order: Today, Goals, Habits, History, Insights, Journal; bottom: Settings, theme, profile.
- Missed days are never red or alarming. Muted dot only.
- No lorem ipsum. User is Alex; goals: maths textbook (12 / 30 chapters), problem solving, Japanese. Categories: Learning, Engineering, Work, Personal.
- Every visible control works. No dead buttons.
- Respect `prefers-reduced-motion`.
- Mobile: bottom nav, checklist first; not a shrunk desktop.

## Review Focus

- Empty state (no activities today, no journal entries, no history): calm message plus an action.
- Rest/unscheduled days are excluded from the completion rate and never shown as missed.
- Measurable habit overshoot (10 of 8 glasses) clamps the ring but keeps the true number.
- Very long habit or goal titles truncate without breaking layout (mobile too).
- Corrupt or old localStorage resets to seed data instead of a blank screen.
- Month boundaries and leap days in the calendar (Feb 2028, 29 days; weeks start Monday).

## File Structure

- `src/data/seed.js`: seed goals, habits, check-ins (about 60 days ending 2026-12-15), journal.
- `src/lib/stats.js`: pure functions.
- `src/lib/store.js`: reducer plus persistence.
- `src/ui/*.js`: one file per screen plus `shell.js`, `palette.js`, `charts.js`, `controls.js`.
- `src/styles.css`: tokens and layout.
- `build.mjs`: concat to `dist/index.html`.
- `test/*.test.mjs`.

### Task 1: Data and stats

**Files:** Create `src/data/seed.js`, `src/lib/stats.js`; Test `test/stats.test.mjs`
**Interfaces:**
- Produces: `seed: {goals, habits, checkins, journal}`; `isScheduled(habit, dateISO): boolean`; `dayStatus(state, dateISO): 'done'|'partial'|'missed'|'rest'|'future'`; `dayProgress(state, dateISO): {done:number,total:number,pct:number}`; `weeklyConsistency(state, endISO): number`; `streak(state, habitId, endISO): number`; `goalProgress(state, goalId): {current,target,pct,paceDelta}`.

- [ ] **Step 1:** Write failing tests: `dayStatus` returns `rest` when nothing is scheduled; `dayProgress` of 3 of 5 gives `pct === 60`; a measurable 10/8 counts as done; `goalProgress` for maths returns `current 12, target 30`; leap day `2028-02-29` is handled.
- [ ] **Step 2:** Run `node --test test/` and confirm failure.
- [ ] **Step 3:** Implement seed (Alex's five activities plus extras so each category appears) and stats. Dates are ISO strings and day arithmetic uses UTC to avoid DST drift.
- [ ] **Step 4:** Run `node --test test/` and confirm pass.
- [ ] **Step 5:** Commit.

### Task 2: Store

**Files:** Create `src/lib/store.js`; Test `test/store.test.mjs`
**Interfaces:**
- Consumes: Task 1 `seed`.
- Produces: `reducer(state, action)`; actions `toggle{habitId,date}`, `setValue{habitId,date,value}`, `addHabit`, `updateHabit`, `pauseHabit`, `archiveHabit`, `addGoal`, `saveNote{date,text}`, `addJournal`, `setTheme`; `load(storage): state`, `save(storage, state)`.

- [ ] **Step 1:** Failing tests: toggle flips a check-in and keeps history; `setValue` updates measurable progress; paused habits are not scheduled; `load` with invalid JSON returns seed.
- [ ] **Step 2:** Run and confirm failure.
- [ ] **Step 3:** Implement reducer and load/save (immutable updates).
- [ ] **Step 4:** Run and confirm pass.
- [ ] **Step 5:** Commit.

### Task 3: Shell, styles, Today

**Files:** Create `src/styles.css`, `src/ui/shell.js`, `src/ui/controls.js`, `src/ui/today.js`, `build.mjs`
**Interfaces:**
- Consumes: Tasks 1-2.
- Produces: `App` with hash routing (`#/today` etc.); `Check({done,onToggle})`; `Ring`; `useStore()`.

- [ ] **Step 1:** Implement the shell: compact sidebar, theme toggle, mobile bottom bar, keys `1-6`, `N`, `[` and `]` to change day.
- [ ] **Step 2:** Implement Today: editorial header, oversized `3 / 5` with a thin lime line, weekly consistency, category groups on hairlines (not cards), custom check with a 180ms tick, measurable stepper, quick-add, empty state.
- [ ] **Step 3:** Run `node build.mjs`, open `dist/index.html`, and verify at 1440, 820 and 390 widths that toggling updates totals instantly and survives reload.
- [ ] **Step 4:** Commit.

### Task 4: Goals and Habits

**Files:** Create `src/ui/goals.js`, `src/ui/habits.js`
- [ ] **Step 1:** Goals list with segmented progress, deadline pace and status; detail view showing linked habits and a contribution timeline; create-goal flow.
- [ ] **Step 2:** Habits workspace: type switcher (binary, measurable, observation), two-step create with "More options" (schedule, goal link, target), edit, pause, archive; observation takes a note and a number.
- [ ] **Step 3:** Verify every control works and a created habit appears on Today; commit.

### Task 5: History, Insights, Journal

**Files:** Create `src/ui/history.js`, `src/ui/insights.js`, `src/ui/journal.js`, `src/ui/charts.js`
**Interfaces:** `Bars`, `Line`, `Heatmap` take plain arrays and render SVG with no legends unless needed.

- [ ] **Step 1:** History: Monday-first month grid with four states, month navigation, a day panel (activities and notes) that can edit a past day.
- [ ] **Step 2:** Insights: weekly bars, monthly line, habit consistency, goal progress, category share, water trend, in calm copy.
- [ ] **Step 3:** Journal: wide serif-free writing column, entry list, link to goal or habit, save.
- [ ] **Step 4:** Verify; commit.

### Task 6: Palette and polish

**Files:** Create `src/ui/palette.js`
- [ ] **Step 1:** `Cmd/Ctrl+K` palette with navigation, "New habit", "New goal", theme, and jump-to-date commands; focus trap, Esc closes.
- [ ] **Step 2:** Screen transitions, hover states and reduced-motion; check contrast of text at 4.5:1 in both themes.
- [ ] **Step 3:** Screenshot all six screens in both themes and at three widths; fix visual defects; commit.

### Task 7: Publish

- [ ] **Step 1:** Fill the Design System artifact: `tokens.json` (dark and light), `README.md` brand book, cover, index last.
- [ ] **Step 2:** Publish `dist/index.html` as an interactive page artifact and give the link.

## Self-review

Every brief section maps to a task: Today (3), Goals and Habits (4), History, Insights, Journal (5), palette, motion and responsive (3 and 6), data (1), tokens (7). Names match across tasks.
