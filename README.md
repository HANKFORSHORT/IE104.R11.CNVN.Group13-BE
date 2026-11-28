# Astra Online Judge backend

Astra is the algorithm practice and contest site built by Group 13 for IE104 (Internet and Web Technology), class R11.CNVN, at UIT, VNU-HCM. This CommonJS Node.js API serves the [Astra frontend](https://github.com/HANKFORSHORT/IE104.R11.CNVN.Group13-FE). The frontend is hosted on GitHub Pages; this API is hosted on Render and stores its data in MySQL on Aiven. The code also calls OnlineCompiler for judging, Google/Facebook for optional sign-in, and SMTP for password resets.

## Stack and layout

- Node.js 20+ and Express 5; tested here with Node 26.8.1.
- MySQL 8.4 via `mysql2/promise`, with TLS for a remote host.
- `bcryptjs` for password hashes, signed JWT sessions in HttpOnly cookies, `cors`, `dotenv`, and `nodemailer`.

```text
server.js              Express entry point; npm start and Render use this file
db.js                  MySQL connection pool and TLS setup
src/config.js           frontend origins, JWT and OAuth configuration
src/routes/             HTTP routes, including preserved legacy /api routes
src/controllers/        V1 request/response handlers
src/services/           account logic, mail, OAuth and OnlineCompiler calls
src/repositories/       V1 database queries
src/middlewares/        authentication, origin policy and V1 errors
src/utils/              cookies, JWT and HTTP errors
db/migrations/          versioned SQL schema
db/seeds/               optional sample profile data
certs/ca.pem            bundled public CA certificate for remote MySQL
scripts/                migration, guarded demo seeds and no-DB smoke check
test/                   Node test-runner tests
docs/                   current API, baseline and manual test guides
db_docs/                historical course database and OAuth notes
```

`server.js` and the `npm start` command remain at the repository root for deployment compatibility. `db.js` remains at the root because the migration and seed scripts import it. The older `/api/*` responses and newer `/api/v1/*` responses intentionally have different envelopes; see [API reference](docs/API.md).

## Run locally

Prerequisites: Node.js 20+, npm, and a **disposable** MySQL 8 instance with a user allowed to create tables. Optional features need their own provider accounts. The API starts without OAuth, SMTP or OnlineCompiler credentials, but those features cannot complete until configured.

```sh
git clone https://github.com/HANKFORSHORT/IE104.R11.CNVN.Group13-BE.git
cd IE104.R11.CNVN.Group13-BE
npm ci
cp .env.example .env
```

Edit `.env`: enter the local `DB_*` values, set `FRONTEND_ORIGIN=http://localhost:5500`, `FRONTEND_URL=http://localhost:5500/`, and replace `JWT_SECRET` with at least 32 random bytes. For example, generate a secret with `openssl rand -hex 32`; paste it into `.env`, never into Git. The sample `.env.example` lists every supported variable.

```sh
npm run db:migrate
npm start
curl http://localhost:3000/api/health
```

A healthy database returns JSON with `status: "ok"` and `database: "connected"`. To use the companion frontend locally, serve it at `http://localhost:5500` and add `?local=1` to its page URL so it calls `http://localhost:3000`. The API permits the configured frontend origin and accepts credentialed browser requests. If MySQL is absent, `npm start` still opens the listener but DB-backed endpoints, including `/api/health`, return their existing 500 responses.

`npm run db:migrate` records checksums in `schema_migrations` and skips migrations already applied. Use the sample seeds only on a local or explicitly disposable database: `npm run db:seed:profiles` adds view-only users; `npm run db:seed:demo-user-41` adds illustrative data to existing user 41. The scripts reject production and require `ALLOW_REMOTE_DEMO_SEED=1` for a remote disposable database. Do not run either against the live Aiven database.

## Environment variables

Set these in `.env` locally or in Render's environment settings. “Startup” means the server's existing config requires the value before it can listen. Other values are needed only when the named feature is used.

| Name | Purpose | Required | Example/placeholder |
| --- | --- | --- | --- |
| `NODE_ENV` | Cookie security mode; set `production` on Render | No | `development` |
| `PORT` | HTTP listener; Render supplies it | No | `3000` |
| `DB_HOST` | MySQL host | For DB features | `localhost` |
| `DB_PORT` | MySQL port | No | `3306` |
| `DB_USER` | MySQL user | For DB features | `astra_dev` |
| `DB_PASSWORD` | MySQL password | For DB features | `replace_me` |
| `DB_NAME` | MySQL schema | For DB features | `astra_dev` |
| `DB_SSL_CA_PATH` | Optional custom CA path; bundled CA is default for remote hosts | No | `/path/to/ca.pem` |
| `FRONTEND_ORIGIN` | Allowed browser origin | Startup unless `FRONTEND_ORIGINS` | `http://localhost:5500` |
| `FRONTEND_ORIGINS` | Optional comma-separated origin allow-list | No | `http://localhost:5500` |
| `FRONTEND_URL` | Frontend base URL for redirects and reset links | Startup | `http://localhost:5500/` |
| `JWT_SECRET` | JWT signing key, at least 32 bytes | Startup | generate locally |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | If Google enabled | provider ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth secret | If Google enabled | provider secret |
| `GOOGLE_CALLBACK_URL` | Google callback registered with provider | If Google enabled | `http://localhost:3000/api/v1/auth/google/callback` |
| `FACEBOOK_APP_ID` | Facebook OAuth app ID | If Facebook enabled | provider ID |
| `FACEBOOK_CLIENT_SECRET` | Facebook OAuth secret | If Facebook enabled | provider secret |
| `FACEBOOK_CALLBACK_URL` | Facebook callback registered with provider | If Facebook enabled | `http://localhost:3000/api/v1/auth/facebook/callback` |
| `FACEBOOK_GRAPH_VERSION` | Facebook API version | No | `v27.0` |
| `SMTP_HOST` | Password reset mail server | For reset email | provider host |
| `SMTP_PORT` | SMTP port | No | `587` |
| `SMTP_SECURE` | Implicit TLS mode | No | `false` |
| `SMTP_USER` | SMTP login; pair with password | No | provider user |
| `SMTP_PASSWORD` | SMTP password; pair with user | No | provider secret |
| `SMTP_FROM` | Approved sender address | For reset email | `Astra <no-reply@example.test>` |
| `ONLINECOMPILER_URL` | Judge API base URL | No | `https://api.onlinecompiler.io` |
| `ONLINECOMPILER_API_KEY` | Judge API credential | For submissions | provider key |
| `ALLOW_REMOTE_DEMO_SEED` | Allows seeds on a remote **disposable** DB | No | unset normally |

The Google and Facebook settings are each all-or-none groups. `FRONTEND_URL`'s origin must appear in the allowed origins. The backend has no fallback real credentials. The API intentionally retains its current startup validation and its current error behavior when an optional integration is unavailable.

## API at a glance

The detailed field and status-code contract is in [docs/API.md](docs/API.md). All paths below are relative to the API base URL. Private V1 calls need the session cookie; V1 writes also need the configured `Origin` header.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | No | Database-backed health check |
| GET | `/api/problems`, `/api/problems/:slug` | No | Problem list and detail |
| POST | `/api/submissions` | Yes | Judge a solution synchronously |
| GET | `/api/profiles/:handle` | No | Legacy public profile |
| POST | `/api/v1/auth/register`, `/api/v1/auth/login`, `/api/v1/auth/logout` | No | Email sign-up, sign-in, sign-out |
| POST | `/api/v1/auth/forgot-password`, `/api/v1/auth/reset-password` | No | Password recovery |
| POST | `/api/v1/auth/change-password` | Yes | Change own password |
| GET | `/api/v1/auth/me` | Yes | Current session user |
| GET | `/api/v1/auth/{google,facebook}` | No | Start OAuth |
| GET | `/api/v1/auth/{google,facebook}/link` | Yes | Link provider to current account |
| GET | `/api/v1/auth/{google,facebook}/callback` | OAuth state | Complete OAuth redirect |
| GET, PATCH | `/api/v1/me` | Yes | Own profile and edits |
| PATCH | `/api/v1/me/settings` | Yes | Own preferences |
| GET | `/api/v1/me/submissions`, `/api/v1/me/solved`, `/api/v1/me/notifications` | Yes | Paginated own activity |
| PATCH | `/api/v1/me/notifications/:id` | Yes | Mark one notification read |
| POST | `/api/v1/me/notifications/read-all` | Yes | Mark all notifications read |
| GET | `/api/v1/rankings`, `/api/v1/users/:username`, `/api/v1/users/:username/solved` | No/optional | Rankings and public account data |

For example, `GET /api/v1/me/submissions?limit=10` returns `{ "data": { "items": [...], "nextCursor": null } }`. The FE uses `runtimeMs` and `memoryKb` from each submission item when recorded; old records can have null metrics. `POST /api/submissions` accepts `{ "slug": "a-plus-b", "compiler": "g++-15", "code": "..." }` and returns `{ "success": true, "data": { "submissionId": "17", "verdict": "AC", "score": 100 } }` on a successful judged submission. Examples are illustrative; actual IDs and verdicts depend on the database and judge.

## Deploy on Render with Aiven

1. Use the existing Render Web Service connected to this backend repository. Keep its current deployment branch and settings until the team checks them in the Render dashboard; no `render.yaml` or Procfile is tracked. The code's verified start command is `npm start` (`node server.js`). `npm ci` is a reproducible build/install command for a new service; confirm the existing dashboard build command before changing it.
2. Set `NODE_ENV=production`, `FRONTEND_ORIGIN=https://hankforshort.github.io`, and `FRONTEND_URL=https://hankforshort.github.io/IE104.R11.CNVN.Group13-FE/`. Supply a private `JWT_SECRET` of at least 32 bytes. If multiple origins are needed, use `FRONTEND_ORIGINS` with the frontend URL's origin included.
3. Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` from Aiven. The current `db.js` enables TLS automatically for a non-local host and uses `certs/ca.pem` unless `DB_SSL_CA_PATH` is set. Confirm the certificate matches your Aiven service; this checkout cannot validate the live database.
4. Configure `ONLINECOMPILER_API_KEY` for judging. Configure Google/Facebook groups and SMTP only for features the team uses. OAuth callback URLs must exactly match their provider registration; see [OAuth notes](db_docs/OAUTH_SETUP.md).
5. Ensure the required migrations were applied to the intended database. Keep the existing health check path `/api/health`. After deployment, run the [manual smoke checklist](docs/SMOKE_TEST.md) against the production URL with a team-controlled account.

Render's free tier can cold start, and a browser may block the cross-site session cookie between GitHub Pages and Render. The backend keeps the current cookie and CORS behavior. The OnlineCompiler call is synchronous and sends at most ten database test cases per submission; this branch does not alter that limit or third-party service architecture.

## Testing and project notes

```sh
npm test                    # 11 isolated tests; no live database required
npm run smoke:unconfigured  # 30 requests across all 29 route patterns, no live services
npm audit                   # dependency advisory check
```

For database, OAuth, SMTP and judge success paths, use the [manual smoke checklist](docs/SMOKE_TEST.md) with team-owned test accounts. The [cleanup baseline](docs/BASELINE.md) records pre-cleanup results. Historical database design documents remain in `db_docs/` for course context. There is no standalone `LICENSE` file; the team should confirm its intended license before adding one. Contributors are recorded in Git history.
