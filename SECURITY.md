# Security Policy

## Architecture & Threat Model

PULSE is a **single-user, self-hosted** application with **no built-in authentication**:
- The Go API (`:8080`) and PostgreSQL (`:5432`) run on an internal Docker network and must never be published directly to host or public interfaces.
- Only the Next.js `web` container (`127.0.0.1:3000`) is published.

### Exposing PULSE safely
Do **not** expose port `3000` directly to the public internet without authentication. Recommended setups:
1. **Private VPN:** Tailscale / Tailscale Serve or WireGuard.
2. **Zero Trust:** Cloudflare Tunnel + Cloudflare Access.
3. **Reverse Proxy Auth:** Caddy or Nginx requiring Basic Auth on `/app`, `/app/*`, and `/api/*`.

### Secrets hygiene
- Generate a strong, URL-safe `POSTGRES_PASSWORD` (e.g. `openssl rand -hex 24`) in `.env` with `chmod 600 .env`.
- Never commit `.env` or reverse-proxy credential files.

## Reporting a Vulnerability

If you discover a security issue, please do **not** open a public GitHub issue. Use GitHub's private vulnerability reporting (Security Advisories) on this repository or contact the maintainer directly with reproduction steps.
