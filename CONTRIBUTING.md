# Contributing to PULSE

Thank you for your interest in contributing to **PULSE**!

## Philosophy

PULSE is intentionally focused and calm:
- **Simple data model:** Goals, Activities (Binary / Measurable / Observation), Check-ins, and Journal entries.
- **Server-owned stats:** All derived numbers (progress, streaks, pace, consistency) live in `api/internal/stats`, never duplicated as ad-hoc math in the UI.
- **No bloat:** Avoid adding accounts, telemetry, gamified scores, or unnecessary settings without a clear user need.

## Development Setup

### Prerequisites
- Go 1.24+
- Node.js 22+
- PostgreSQL 16+ (or Docker)

### 1. Fork & Clone
```sh
git clone https://github.com/worty76/pulse.git
cd pulse
```

### 2. Backend (`api/`)
```sh
createdb pulse_dev && createdb pulse_test
cd api
export DATABASE_URL="postgres://postgres@127.0.0.1:5432/pulse_dev?sslmode=disable"
go run ./cmd/pulse-seed
PULSE_ADDR=127.0.0.1:8080 go run ./cmd/pulse-api
```

### 3. Frontend (`web/`)
```sh
cd web
npm install
API_ORIGIN=http://127.0.0.1:8080 npm run dev
```

## API Changes (OpenAPI-First)

`openapi.yaml` is the contract between `api/` and `web/`:
1. Update `openapi.yaml`.
2. Regenerate the TypeScript client types:
   ```sh
   cd web && npm run gen:api
   ```
3. Implement the Go handler + tests in `api/` and wire it in `web/`.

## Checks Before Opening a PR

Run all checks locally and make sure they pass (or use `make check` from the repo root):

```sh
# Everything (requires Postgres for API integration tests)
make check

# Or individually:
cd api && gofmt -l . && go vet ./... && go test -race ./...
cd ../web && npm run typecheck && npm test && npm run build
```

Also verify empty-database states (no habits, no goals, no check-ins) so no page crashes on null or empty API responses.

## Architecture Notes

- **Snapshot caching:** `Store.Snapshot` in `api/internal/store/state.go` caches the read-only state per calendar day and invalidates on any write (`CreateActivity`, `UpdateActivity`, `SetStatus`, `CreateGoal`, `UpdateGoal`, `UpsertCheckin`, `DeleteCheckin`, `Import`, `Reset`). If you add a new write method that mutates activities, gaps, goals, or check-ins, call `s.invalidateSnapshot()` after it succeeds.
- **Landing page:** The public landing page at `/` is served statically from `web/lib/landing.html` via `web/app/route.ts`. Keep it free of authenticated API calls so reverse-proxy auth can protect `/app` and `/api` independently.

## Pull Request Guidelines

- Keep PRs focused on one clear change.
- Include a brief description of **what** changed and **why**.
- For UI changes, attach before/after screenshots (desktop and mobile widths if layout changed).
- Never commit `.env` files, personal hostnames/IPs, or secrets.
