<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/svg/pulse-logo-horizontal-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/brand/svg/pulse-logo-horizontal-light.svg" />
  <img alt="PULSE" src="docs/brand/png/pulse-logo-horizontal-dark-2x.png" height="56" />
</picture>

<br />

**Your progress is what you do.**

A self-hosted, single-user habit, goal, and daily-execution tracker built with **Go**, **PostgreSQL**, and **Next.js**.

[Quick Start](#quick-start-docker-compose) · [Screenshots](#screenshots) · [Keyboard Shortcuts](#keyboard-shortcuts) · [Self-Hosting & Security](#self-hosting--security) · [Local Development](#local-development) · [Contributing](CONTRIBUTING.md)

</div>

---

![PULSE Landing Page](docs/screenshots/landing-dark.png)

## Why PULSE?

Most trackers ask you to configure dashboards, formulas, and productivity scores. **PULSE** keeps the model intentionally small:

1. **Goals** set direction (e.g., *Finish Mathematics Fundamentals — 30 chapters*).
2. **Activities** do the repeatable work in one of three shapes:
   - **Binary** — did it or didn't (*Study one chapter*, *Go for a run*).
   - **Measurable** — a number against a daily target (*8 glasses of water*, *10 Japanese words*).
   - **Observation** — record a number and a short note (*Review production metrics*).
3. **Check-ins** record what actually happened today. Progress, streaks, pace markers, and consistency are computed automatically by the Go server — nobody types a percentage by hand.

Rest days never penalize consistency, and pausing or archiving an activity is stored as honest date gaps.

---

## Screenshots

### Today — Your daily execution view
![PULSE Today View](docs/screenshots/app-today.png)

### Goals — Real progress fed directly by your activities
![PULSE Goals View](docs/screenshots/app-goals.png)

### Insights — Patterns without the pressure
![PULSE Insights View](docs/screenshots/app-insights.png)

---

## Quick Start (Docker Compose)

**Requirements:** [Docker](https://docs.docker.com/get-docker/) with Docker Compose v2.

### 1. Clone the repository
```sh
git clone https://github.com/worty76/pulse.git
cd pulse
```

### 2. Create your `.env` file
```sh
cp .env.example .env
```

Generate a strong, URL-safe password for PostgreSQL and put it in `.env` as `POSTGRES_PASSWORD`:
```sh
openssl rand -hex 24
```

Lock down `.env` permissions:
```sh
chmod 600 .env
```

### 3. Build and start PULSE
```sh
docker compose up -d --build
```

Wait until all containers are healthy (`docker compose ps`), then open:
- **Landing page:** `http://localhost:3000/`
- **App:** `http://localhost:3000/app`

> **Tip:** Open **Settings** (bottom-left gear icon) and set your **Time zone** after first start — "today" is computed in that time zone.

### 4. (Optional) Load sample data
Want to try PULSE with the populated **"Alex"** demo profile (dated relative to today) on an empty database?

```sh
docker compose exec api pulse-seed
```

`pulse-seed` refuses to run if your database already has data. Pass `-force` only if you intentionally want to wipe and replace existing data.

---

## Keyboard Shortcuts

PULSE is designed to be fast from the keyboard:

| Key | Action |
|---|---|
| `⌘K` / `Ctrl+K` | Open command palette |
| `1` – `6` | Jump between Today, Goals, Habits, History, Insights, Journal |
| `N` | Create a new activity or goal |
| `T` | Toggle dark / light theme |
| `?` | Show all shortcuts |

---

## Self-Hosting & Security

PULSE is a **single-user app with no built-in login**:
- **PostgreSQL (`5432`)** and the **Go API (`8080`)** live on an internal Docker network and are **never published** on the host.
- Only the **Next.js `web`** service is published on `127.0.0.1:3000`, proxying `/api/*` internally to the Go API.

**Do not expose port `3000` directly to the public internet without authentication.** Choose one of these safe options:

1. **Private VPN (recommended):** Access PULSE over **Tailscale** (`tailscale serve --bg --https=3000 3000`) or **WireGuard**.
2. **Optional built-in Caddy Basic Auth profile:**
   - Copy `Caddyfile.example` to `Caddyfile` (`chmod 600 Caddyfile`) and replace `<username>` + `<bcrypt-hash>` (generated via `docker run --rm caddy:2-alpine caddy hash-password --plaintext 'your-password'`).
   - Start with `docker compose --profile auth up -d` (exposes `127.0.0.1:3002` with `/` public and `/app*` + `/api/*` protected by Basic Auth).
3. **Cloudflare Tunnel + Cloudflare Access:** Put a Zero Trust Access policy in front of your subdomain.

See [SECURITY.md](SECURITY.md) for the full security model.

---

## Backups & Restore

All application state lives in PostgreSQL.

**Create a compressed backup:**
```sh
docker compose exec -T db pg_dump -U pulse -d pulse | gzip > pulse-$(date +%F).gz
```

**Restore into a fresh database:**
```sh
gunzip -c pulse-YYYY-MM-DD.gz | docker compose exec -T db psql -U pulse -d pulse -v ON_ERROR_STOP=1
```

**Update to a newer version:**
```sh
git pull
docker compose up -d --build
```

---

## Architecture & Project Layout

```text
api/               Go 1.24 HTTP API (chi, pgx, sqlc, embedded goose migrations)
  internal/stats/  Server-owned progress, streak, pace, and insight calculations
web/               Next.js 15 App Router frontend (React 19, TanStack Query)
openapi.yaml       API contract (source of truth for generated TypeScript types)
docs/              Design notes and screenshots
reference/         Design system tokens and standalone HTML prototype
scripts/           Browser E2E and screenshot verification scripts
```

---

## Local Development

**Prerequisites:** Go 1.24+, Node.js 22+, PostgreSQL 16+.

```sh
# 1. Create local databases
createdb pulse_dev && createdb pulse_test

# 2. Seed and start the Go API
cd api
export DATABASE_URL="postgres://postgres@127.0.0.1:5432/pulse_dev?sslmode=disable"
go run ./cmd/pulse-seed
PULSE_ADDR=127.0.0.1:8080 go run ./cmd/pulse-api

# 3. Start the Next.js dev server (in another terminal)
cd web
npm install
API_ORIGIN=http://127.0.0.1:8080 npm run dev
```

### Running Tests
```sh
# Backend
cd api && go vet ./... && go test -race ./...

# Frontend
cd web && npm run typecheck && npm test && npm run build
```

---

## Contributing

Contributions, bug reports, and focused improvements are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## License

Released under the [MIT License](LICENSE).
