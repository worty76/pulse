# PULSE

> Your progress is what you do.

**PULSE** is a self-hosted, single-user habit, goal, and daily-execution tracker. Goals set direction, activities do the repeatable work, and daily check-ins keep progress honest — no formulas, no productivity scores, nothing else to configure.

Built with **Go**, **PostgreSQL**, and **Next.js 15**, packaged to run cleanly on a laptop, home server, or mini PC with Docker Compose.

---

## Features

- **Three activity shapes:** **Binary** (done / not done), **Measurable** (number against a daily target), and **Observation** (record a reading and a note).
- **Goals linked to real work:** Progress and pace indicators are derived automatically by the server from actual check-ins — nobody types a percentage.
- **Honest history:** Rest days never penalize consistency; pause, resume, and archive are recorded as date gaps.
- **Insights & Journal:** 15-week heatmap, 10-week trend, measurable sparklines, and a lightweight journal linked to your goals and activities.
- **Keyboard-first UI:** Command palette (`⌘K`), single-key screen navigation (`1`–`6`), quick create (`N`), theme toggle (`T`), and full dark/light themes.
- **Private & self-hosted:** Runs locally with zero telemetry, zero external tracking, and simple `pg_dump` backups.

---

## Quick Start (Docker Compose)

```sh
git clone https://github.com/worty76/pulse.git
cd pulse
cp .env.example .env
# Edit .env and set a strong, URL-safe POSTGRES_PASSWORD (e.g. `openssl rand -hex 24`)
docker compose up -d --build
```

Open:
- Landing page: `http://localhost:3000/`
- App: `http://localhost:3000/app`

Set your time zone in **Settings** after first launch — "today" is computed in that time zone.

### Optional: load sample data

To explore with the sample "Alex" profile (dated relative to today) on an empty database:

```sh
docker compose exec api pulse-seed
```

`pulse-seed` refuses to run if data already exists. Pass `-force` only if you want to wipe and replace existing data.

---

## Security & Exposing Beyond Localhost

PULSE is a **single-user app with no built-in login**. By design:
- PostgreSQL (`5432`) and the Go API (`8080`) stay on an internal Docker network and are **never published** on the host.
- Only `web` (`127.0.0.1:3000`) is published, and it proxies `/api/*` to the Go API.

If you want to access PULSE from other devices, put it behind your own access layer:
- **Tailscale / WireGuard** (recommended for private access), or
- **Cloudflare Access** or a **reverse proxy with Basic Auth** (e.g., Caddy or Nginx protecting `/app*` and `/api/*`).

See [SECURITY.md](SECURITY.md) for details.

---

## Architecture & Layout

```text
api/           Go 1.24 service (chi, pgx, sqlc, embedded goose migrations)
web/           Next.js 15 App Router frontend (React 19, TanStack Query)
openapi.yaml   API contract (source of truth for generated web client types)
scripts/       Browser E2E and screenshot verification scripts
docs/          Additional project documentation
```

The Go API owns every derived metric (progress, streaks, pace, weekly consistency, projections).

---

## Local Development

```sh
# 1. Create local Postgres 16 databases
createdb pulse_dev && createdb pulse_test

# 2. Run the Go API
cd api
export DATABASE_URL="postgres://postgres@127.0.0.1:5432/pulse_dev?sslmode=disable"
go run ./cmd/pulse-seed
PULSE_ADDR=127.0.0.1:8080 go run ./cmd/pulse-api

# 3. Run the Next.js frontend
cd ../web
npm install
API_ORIGIN=http://127.0.0.1:8080 npm run dev
```

### Running Tests

```sh
# Backend (integration tests use PULSE_TEST_DATABASE_URL)
cd api && go test -race ./...

# Frontend
cd web && npm test && npm run typecheck && npm run build
```

---

## Backups

Because all state lives in PostgreSQL, a nightly backup is a single command:

```sh
docker compose exec -T db pg_dump -U pulse -d pulse | gzip > pulse-$(date +%F).gz
```

Restore into a fresh database:

```sh
gunzip -c pulse-YYYY-MM-DD.gz | docker compose exec -T db psql -U pulse -d pulse -v ON_ERROR_STOP=1
```

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening a pull request.

## License

[MIT](LICENSE)
