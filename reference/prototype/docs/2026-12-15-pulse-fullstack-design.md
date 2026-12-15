# PULSE full-stack implementation: design

Status: proposed, waiting for approval. Date: 2026-12-15.

## Intent

Turn the PULSE prototype (single HTML file, localStorage, fixed demo date) into a real application: a Go API backed by PostgreSQL and a Next.js frontend, keeping the approved visual design and behaviour. The product philosophy is unchanged: progress is measured by what you do, not by how many features you configure.

## Decisions (made by the user)

- Backend: Go. Frontend: Next.js (landing page and app in one codebase).
- Single user, no authentication.
- Deployment: Docker Compose, self-hosted.

## Goals

- The six screens (Today, Goals, Habits, History, Insights, Journal), the command palette and the keyboard shortcuts behave exactly as in the prototype, now backed by the API.
- The server is the source of truth for all derived numbers (goal progress, pace, consistency, streaks, weekly series).
- "Today" is real: computed in the user's timezone, no fixed demo date.
- Seed command that loads the "Alex" sample data for demos.
- Landing page ships in the same Next.js app at `/`; the app lives under `/app`.

## Non-goals and anti-goals

- No accounts, teams, sharing, notifications or reminders in this version.
- No Redis or RabbitMQ. They add moving parts with nothing to do in a single-user tracker.
- No feature configuration surface. A setting that needs explaining is a failure.
- No offline sync engine. Optimistic updates only.

## Constraints

- No auth means the API must never be exposed to the public internet. Compose binds the API to the internal network only; the browser reaches it through the Next.js server (`/api/*` proxy/rewrite). Cost if wrong: anyone who can reach the host can read and write the data. Adding auth later is a contained change (middleware plus a `user_id` column).
- Go 1.24, PostgreSQL 16, Node 22.

## Approaches considered

1. **Go API + Next.js app (chosen).** Clear boundary, matches the user's strengths, one TypeScript codebase for landing and app. Cost: two runtimes to deploy.
2. Go API + Vite SPA, landing page separate. Lighter app, but two frontend codebases to keep visually in sync.
3. Next.js full-stack with Go only for stats. Rejected: wastes the reason for choosing Go.

## Architecture

Monorepo:

```
pulse/
  api/                 Go module
    cmd/pulse-api/     main, config, graceful shutdown
    cmd/pulse-seed/    loads the Alex sample data
    internal/http/     router (chi), handlers, JSON helpers, error mapping
    internal/store/    pgx + sqlc queries, migrations (goose)
    internal/domain/   types: Activity, Goal, Checkin, JournalEntry
    internal/stats/    pure functions ported from stats.js
  web/                 Next.js (App Router, TypeScript)
    app/(marketing)/   landing page
    app/app/...        the six screens, client components
    lib/api/           client generated from the OpenAPI spec
    lib/stats/         the existing stats.js logic, kept for optimistic UI
  openapi.yaml         single source for the API contract
  docker-compose.yml   postgres, api, web
```

Data flow: the browser talks to Next.js only. Next.js rewrites `/api/*` to the Go service. The app uses TanStack Query with optimistic updates; every check-in writes immediately in the UI and reconciles with the server response.

## Data model (PostgreSQL)

- `settings` (singleton): name, theme, timezone (IANA), week_start.
- `goals`: id, title, why, target, unit, deadline, start, driver_activity_id, status.
- `activities`: id, name, description, category, type (`binary|measurable|observation`), schedule (smallint[] Mon=0), goal_id, start, status, once, target, unit, step.
- `activity_gaps`: activity_id, from_date, to_date NULL. Pause and archive are gaps, as in the prototype, so history stays honest.
- `checkins`: PK (activity_id, date); done, value, note, detail jsonb.
- `day_notes`: date PK, note.
- `journal_entries`: id, title, body, created_at, updated_at; `journal_links` (entry_id, goal_id | activity_id).

Rules carried over from the prototype: goal progress derives from the driver activity's check-ins; rest days (unscheduled or paused) never count against consistency; day statuses are done, partial, missed, rest, open, future.

## API (REST/JSON, contract in `openapi.yaml`)

- `GET /day/{date}`: scheduled activities with their check-ins, day status, progress.
- `PUT /checkins/{activityId}/{date}`: idempotent upsert; `DELETE` clears it.
- `GET/POST/PATCH /activities`, `POST /activities/{id}/status` (pause, resume, archive).
- `GET/POST/PATCH /goals`, `GET /goals/{id}` with progress, pace and status.
- `GET /history?month=YYYY-MM`, `GET /insights?range=...`.
- `GET/POST/PUT/DELETE /journal`.
- `GET/PATCH /settings`, `POST /seed` (dev only, disabled in production config).
- Errors use one shape: `{ "error": { "code", "message" } }`. Dates are `YYYY-MM-DD` strings in the user's timezone; the server never accepts a date more than one day ahead of "today" for check-ins.

## Testing

- `internal/stats`: golden tests. The current `stats.test.mjs` cases become fixtures and the Go port must reproduce them exactly. The same fixtures run against `lib/stats` so the optimistic UI and the server cannot disagree.
- `internal/store`: integration tests against a real PostgreSQL 16 (no mocks).
- `internal/http`: handler tests over the real router and store.
- Web: component tests for the Today screen (toggle, stepper, quick-add) and a Playwright flow reusing the prototype's `e2e.py` scenarios.

## Delivery order

1. API foundation: migrations, store, stats port, check-in and day endpoints, seed. Tested.
2. Today and Goals screens wired to the API.
3. Habits, History, Insights, Journal, command palette.
4. Landing page route, Compose, README.

## Open items

- Visual details of the landing page stay as published in the design canvas; porting it to React is part of step 4.
- If the user later wants multiple users, the migration is: add `users`, add `user_id` to every table, add session middleware.
