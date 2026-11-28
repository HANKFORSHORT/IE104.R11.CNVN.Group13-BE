# Cleanup baseline (2026-11-29)

This is the behavior and repository snapshot at `aab48af`, before cleanup. It is intentionally descriptive; it does not prescribe API changes.

## Inventory

- Runtime: CommonJS Node.js, Express 5, MySQL via `mysql2/promise`.
- Entry point and Render start command: `server.js`, `npm start` = `node server.js`; port is `process.env.PORT || 3000`. No `render.yaml` or Procfile is tracked.
- Dependencies: `bcryptjs`, `cookie-parser`, `cors`, `dotenv`, `express`, `mysql2`, `nodemailer`; lockfile is tracked.
- Persistence: `db.js` creates the MySQL pool; SQL migrations and seeds live in `db/`; `certs/ca.pem` is a CA certificate, not an application credential.
- Integrations: Aiven/MySQL, OnlineCompiler, Google/Facebook OAuth, SMTP, Render hosting. The GitHub Pages frontend calls the Render API URL in `js/config.js`.
- Existing layout: root `server.js` and `db.js`; root `routes/` and `services/`; `src/{config,controllers,middlewares,repositories,routes,services,utils}`; `scripts/` for migration, seed and tests; `test/` for the older profile test; `db_docs/` for historical documentation.
- No local `.env` is present in the cleanup worktree. No usable MySQL, SMTP, OAuth or OnlineCompiler credentials were supplied.

## HTTP contract snapshot

`V1` success responses are `{ "data": ... }` and application errors are `{ "error": { "code", "message" } }`. Legacy routes use `{ "success": true, "data": ... }` or `{ "success": false, "message": ... }`. OAuth routes redirect and use cookies. All `/api/v1` mutating methods require an allowed `Origin` before route handling. Private routes require the signed session cookie.

| Method | Path | Auth | Input | Success result / status | Main non-success statuses |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/health` | No | — | `{status,database,timestamp}` 200 | 500 `{status,message}` |
| GET | `/api/problems` | No | — | `{success,data:[{number,slug,name,difficulty,topics,solve_rate}]}` 200 | 500 legacy error |
| GET | `/api/problems/:slug` | No | slug | `{success,data:{problem fields,tags,languages,samples,editorial}}` 200 | 404,500 legacy error |
| POST | `/api/submissions` | Yes | `{slug,compiler,code}` | `{success,data:{submissionId,verdict,score}}` 200 | 400,401,404,413,500,502 |
| GET | `/api/profiles/:handle` | No | handle | `{success,data:{handle,displayName,bio,countryCode,region,avatarUrl,rating,maxRating,solved,submissionsTotal,activity,achievements}}` 200 | 404,500 legacy error |
| POST | `/api/v1/auth/register` | No | `{username,email,password,displayName?,country?,emailNotifications?}` | `{data:user}` 201 plus cookie | 400,403,409,500 |
| POST | `/api/v1/auth/login` | No | `{email,password}` | `{data:user}` 200 plus cookie | 400,401,403,500 |
| POST | `/api/v1/auth/logout` | No | cookie optional | `{data:{signedOut:true}}` 200 | 403,500 |
| POST | `/api/v1/auth/forgot-password` | No | `{email}` | `{data:{message}}` 200 | 400,403,503,500 |
| POST | `/api/v1/auth/reset-password` | No | `{token,newPassword}` | `{data:{passwordUpdated:true}}` 200 | 400,403,500 |
| POST | `/api/v1/auth/change-password` | Yes | `{currentPassword,newPassword}` | `{data:{changed:true}}` 200 | 400,401,403,409,500 |
| GET | `/api/v1/auth/me` | Yes | cookie | `{data:user}` 200 | 401,500 |
| GET | `/api/v1/auth/{google,facebook}` | No | `returnTo?` | 302 provider redirect and state cookie | 400,503,500 |
| GET | `/api/v1/auth/{google,facebook}/link` | Yes | `returnTo?` | 302 provider redirect and state cookie | 400,401,503,500 |
| GET | `/api/v1/auth/{google,facebook}/callback` | State cookie | provider query | 302 frontend redirect, success or error URL | 302 also on callback failure |
| GET | `/api/v1/me` | Yes | cookie | `{data:ownProfile}` 200 | 401,404,500 |
| PATCH | `/api/v1/me` | Yes | subset of `{username,displayName,bio,avatarUrl,country}` | `{data:ownProfile}` 200 | 400,401,403,409,500 |
| PATCH | `/api/v1/me/settings` | Yes | allowed setting fields | `{data:ownProfile}` 200 | 400,401,403,500 |
| GET | `/api/v1/me/submissions` | Yes | `limit?,cursor?` | `{data:{items:[submission],nextCursor}}` 200 | 400,401,500 |
| GET | `/api/v1/me/solved` | Yes | `limit?,cursor?` | `{data:{items:[solved],nextCursor}}` 200 | 400,401,500 |
| GET | `/api/v1/me/notifications` | Yes | `limit?,cursor?` | `{data:{items:[notification],nextCursor}}` 200 | 400,401,500 |
| PATCH | `/api/v1/me/notifications/:id` | Yes | id | `{data:{id,read:true}}` 200 | 401,403,404,500 |
| POST | `/api/v1/me/notifications/read-all` | Yes | — | `{data:{updated}}` 200 | 401,403,500 |
| GET | `/api/v1/rankings` | Optional | session cookie optional | `{data:{items:[{username,displayName,country,region,rating,solvedCount,friend}]}}` 200 | 500 |
| GET | `/api/v1/users/:username` | No | username | `{data:publicProfile}` 200 | 404,500 |
| GET | `/api/v1/users/:username/solved` | No | username, `limit?,cursor?` | `{data:{items:[solved],nextCursor}}` 200 | 400,404,500 |

`user` from auth has `id,username,email,displayName,avatarUrl,emailVerified`. `publicProfile` has `id,username,displayName,bio,avatarUrl,country,region,rating,maxRating,createdAt,solvedCount,submissionCount,activity,achievements`; `ownProfile` adds `email,linkedProviders,settings`. A submission item has `id,problemSlug,problemTitle,language,status,verdict,score,sizeBytes,submittedAt,runtimeMs,memoryKb`. These field sets come from the current service/controller code and existing tests; database-backed success values were not exercised locally.

## Environment snapshot

| Name | Purpose | Required at startup? | Placeholder/example |
| --- | --- | --- | --- |
| `NODE_ENV` | production cookie behavior and seed guard | No | `development` |
| `PORT` | listener port | No | `3000` |
| `DB_HOST` | MySQL host | Needed for DB routes | `localhost` |
| `DB_PORT` | MySQL port | No | `3306` |
| `DB_USER` | MySQL user | Needed for DB routes | `astra_dev` |
| `DB_PASSWORD` | MySQL password | Needed for DB routes | `replace_me` |
| `DB_NAME` | MySQL database | Needed for DB routes | `astra_dev` |
| `DB_SSL_CA_PATH` | custom CA path; otherwise bundled CA for remote hosts | No | `/path/to/ca.pem` |
| `ALLOW_REMOTE_DEMO_SEED` | explicit remote disposable seed guard | No | `1` only for disposable DB |
| `FRONTEND_ORIGIN` | permitted browser origin | Yes unless `FRONTEND_ORIGINS` | `http://localhost:5500` |
| `FRONTEND_ORIGINS` | comma-separated permitted origins | No | `http://localhost:5500` |
| `FRONTEND_URL` | frontend page URL, redirects and reset links | Yes | `http://localhost:5500/` |
| `JWT_SECRET` | JWT signing secret, minimum 32 bytes | Yes | `replace_with_32_random_bytes` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | optional Google OAuth group | No, all-or-none | placeholders |
| `FACEBOOK_APP_ID`, `FACEBOOK_CLIENT_SECRET`, `FACEBOOK_CALLBACK_URL` | optional Facebook OAuth group | No, all-or-none | placeholders |
| `FACEBOOK_GRAPH_VERSION` | Graph API version | No | `v27.0` |
| `SMTP_HOST`, `SMTP_FROM` | reset email host and sender | Required for reset email | placeholders |
| `SMTP_PORT`, `SMTP_SECURE` | SMTP connection settings | No | `587`, `false` |
| `SMTP_USER`, `SMTP_PASSWORD` | optional SMTP authentication pair | No, both-or-neither | placeholders |
| `ONLINECOMPILER_URL` | compiler API base URL | No | `https://api.onlinecompiler.io` |
| `ONLINECOMPILER_API_KEY` | compiler API credential | Needed for judging | `replace_me` |

## Frontend cross-check

The FE at `IE104.R11.CNVN.Group13-FE` uses `https://ie104-r11-cnvn-group13-be.onrender.com` by default and `http://localhost:3000` with `?local=1`. Its `AstraAPI.request` sends cookies and JSON, expects `{data}` on success and `{error:{code,message}}` on failure. The FE calls the listed auth, account, profile, rankings, problem and submission routes. The problem editor sends `slug`, `compiler`, `code`, plus an extra `problem_slug` that the backend ignores; no route mismatch was found. The legacy `/api/profiles/:handle` is not referenced in FE JS, but is kept because it is a published endpoint and has its own test.

## Baseline verification

- `npm ci --no-audit --no-fund`: passed, 82 packages installed from lockfile.
- `npm test`: 5 of 7 tests passed. Existing failures: auth test expects `__Host-astra_session` under `NODE_ENV=development` but code emits `astra_session`; rankings test supplies a `__Host-astra_session` cookie, while development code reads `astra_session`, so the viewer remains anonymous and its friend assertion fails. These were observed before cleanup and are not silently changed.
- `node --test test/profiles.test.js`: 3 of 3 passed.
- `npm start` with local placeholder settings: listener started on port 39173. No MySQL server was available at `127.0.0.1:3306`, so DB-backed routes returned their existing 500 shapes; no third-party success path was exercised.
- HTTP smoke matrix: 30 requests covered all 29 mounted route patterns without credentials. Results: health 500; legacy DB routes 500 or static 404; submission 401; invalid auth bodies 400; logout 200; OAuth start 503, link 401, callback 302; private account routes 401; public V1 DB routes 500. Exact status and top-level shape were captured from the local run. Repeat this matrix after cleanup and compare.
- No `render.yaml`/Procfile or local `.env` is present. Fresh deployment settings and live Aiven credentials cannot be verified from the checkout.
