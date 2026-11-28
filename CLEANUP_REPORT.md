# Backend cleanup report

Branch: `chore/cleanup-structure` (based on `aab48af`, 2026-11-29). This report is the review record for a behavior-preserving cleanup. No frontend files, live settings, database schema, or production service were changed.

## Summary

- Kept `server.js`, `db.js`, `npm start`, all route mount points, env names, SQL, and the deployed cookie/CORS policy intact.
- Moved the four root legacy route modules into `src/routes/` and the compiler client into `src/services/`, updating imports only.
- Consolidated tests under `test/`, corrected two test fixtures for their intended runtime mode, and added a legacy success-contract test.
- Completed `.gitignore` and `.env.example`; removed one proven unused dependency and one uncalled exported wrapper.
- Added a no-database HTTP smoke script, a manual success/failure checklist, API documentation, and a local/deployment README.
- Compared 30 unauthenticated requests over all 29 route patterns before and after; status codes and top-level response shapes matched.
- Verified 11 tests pass after cleanup. Live Aiven, SMTP, OAuth, and judge success paths remain unverified without credentials.

## Before / after structure

Before (`aab48af`):

```text
server.js, db.js, package.json, package-lock.json
routes/                 four legacy route handlers
services/               OnlineCompiler client
src/                    V1 config, routes, controllers, services, repositories, middleware, utils
scripts/                migrations, seeds, four test scripts
test/                   legacy profile test
db/, db_docs/, certs/    SQL, historical course docs, public CA
```

After:

```text
server.js, db.js, package.json, package-lock.json   same runtime entry and database module
src/routes/             all route modules, including the preserved legacy handlers
src/controllers/        V1 HTTP handlers
src/services/           V1 logic, mail/OAuth, compiler client, submission metrics
src/repositories/       V1 database queries
src/middlewares/, utils/, config.js   existing policies and helpers
test/                   all Node test-runner tests
scripts/                migrations, seeds, no-DB HTTP smoke script
docs/                   API, baseline, manual smoke checklist
db/, db_docs/, certs/    unchanged SQL, historical course docs, public CA
.env.example, .gitignore, .editorconfig, README.md, CLEANUP_REPORT.md
```

The legacy routes still contain some SQL and response handling in one module. Splitting them further would add risk without improving the API contract in this cleanup.

## Change log

| Category | Commits | Change |
| --- | --- | --- |
| Baseline | `e62c91d` | Recorded pre-cleanup inventory, HTTP contract, FE use, and observed test results. |
| Hygiene | `5070142`, `62ee4f9` | Completed ignore/template, added EditorConfig, fixed repository metadata. |
| Structure | `e7fb458`, `ae0854a`, `cc658b2` | Relocated legacy routes, compiler client, and tests; updated imports and test script. |
| Code quality | `abc9eab`, `dac7c40`, `44930b3` | Removed uncalled wrapper and verbose judge output, clarified comments, added final newlines in a separate style commit. |
| Dependencies | `57bc696` | Removed unused `cookie-parser` and updated lockfile. |
| Security | `5070142`, `dac7c40` | Kept local `.env` ignored; removed raw third-party response logging. No auth/CORS policy change. |
| Integrations | `ae0854a` | Placed the existing compiler integration beside other services without changing its call. |
| Docs | `2d724c2`, `677f8df`, `ed9c37c`, `d0fc7d5` | Added accurate route reference, setup/deployment guide, endpoint checklist, and test-count correction. |
| Tests | `449e7e1`, `34848e7`, `0d3310a` | Fixed test-only cookie mode assumptions, added HTTP smoke and legacy success-contract coverage. |

## Contract table

The following table lists every mounted method/path pattern. The Google and Facebook routes are shown separately. Statuses and success envelopes are the pre-cleanup code contract and are unchanged on this branch. See `docs/API.md` for field lists and examples. Database-backed success responses were checked by code review and isolated tests where possible, not against a live database.

| Method | Path | Auth | Request | Success response | Statuses from code |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/health` | No | — | `{status:"ok",database,timestamp}` | 200,500 |
| GET | `/api/problems` | No | — | `{success:true,data:[problemSummary]}` | 200,500 |
| GET | `/api/problems/:slug` | No | slug path | `{success:true,data:problemDetail}` | 200,404,500 |
| POST | `/api/submissions` | Yes | `{slug,compiler,code}` | `{success:true,data:{submissionId,verdict,score}}` | 200,400,401,404,413,500,502 |
| GET | `/api/profiles/:handle` | No | handle path | `{success:true,data:legacyProfile}` | 200,404,500 |
| POST | `/api/v1/auth/register` | No | `{username,email,password,displayName?,country?,emailNotifications?}` | `{data:authUser}` and cookie | 201,400,403,409,500 |
| POST | `/api/v1/auth/login` | No | `{email,password}` | `{data:authUser}` and cookie | 200,400,401,403,500 |
| POST | `/api/v1/auth/logout` | No | cookie optional | `{data:{signedOut:true}}` and cleared cookie | 200,403,500 |
| POST | `/api/v1/auth/forgot-password` | No | `{email}` | `{data:{message}}` | 200,400,403,503,500 |
| POST | `/api/v1/auth/reset-password` | No | `{token,newPassword}` | `{data:{passwordUpdated:true}}` | 200,400,403,500 |
| POST | `/api/v1/auth/change-password` | Yes | `{currentPassword,newPassword}` | `{data:{changed:true}}` | 200,400,401,403,409,500 |
| GET | `/api/v1/auth/me` | Yes | cookie | `{data:authUser}` | 200,401,500 |
| GET | `/api/v1/auth/google` | No | `returnTo?` | 302 to Google, state cookie | 302,400,503,500 |
| GET | `/api/v1/auth/google/link` | Yes | `returnTo?` | 302 to Google, state cookie | 302,400,401,503,500 |
| GET | `/api/v1/auth/google/callback` | OAuth state | provider query | 302 to frontend success or error URL | 302 |
| GET | `/api/v1/auth/facebook` | No | `returnTo?` | 302 to Facebook, state cookie | 302,400,503,500 |
| GET | `/api/v1/auth/facebook/link` | Yes | `returnTo?` | 302 to Facebook, state cookie | 302,400,401,503,500 |
| GET | `/api/v1/auth/facebook/callback` | OAuth state | provider query | 302 to frontend success or error URL | 302 |
| GET | `/api/v1/me` | Yes | cookie | `{data:ownProfile}` | 200,401,404,500 |
| PATCH | `/api/v1/me` | Yes | subset of `{username,displayName,bio,avatarUrl,country}` | `{data:ownProfile}` | 200,400,401,403,409,500 |
| PATCH | `/api/v1/me/settings` | Yes | subset of `{isEmailNotificationEnabled,isSiteNotificationEnabled,isProfilePublic,isSourcePublic,theme}` | `{data:ownProfile}` | 200,400,401,403,500 |
| GET | `/api/v1/me/submissions` | Yes | `limit?,cursor?` | `{data:{items:[submission],nextCursor}}` | 200,400,401,500 |
| GET | `/api/v1/me/solved` | Yes | `limit?,cursor?` | `{data:{items:[solved],nextCursor}}` | 200,400,401,500 |
| GET | `/api/v1/me/notifications` | Yes | `limit?,cursor?` | `{data:{items:[notification],nextCursor}}` | 200,400,401,500 |
| PATCH | `/api/v1/me/notifications/:id` | Yes | id path | `{data:{id,read:true}}` | 200,401,403,404,500 |
| POST | `/api/v1/me/notifications/read-all` | Yes | — | `{data:{updated}}` | 200,401,403,500 |
| GET | `/api/v1/rankings` | Optional | cookie optional | `{data:{items:[ranking]}}` | 200,500 |
| GET | `/api/v1/users/:username` | No | username path | `{data:publicProfile}` | 200,404,500 |
| GET | `/api/v1/users/:username/solved` | No | username path, `limit?,cursor?` | `{data:{items:[solved],nextCursor}}` | 200,400,404,500 |

All `/api/v1` writes retain the allowed-Origin check; authenticated routes retain the existing signed cookie requirement. The frontend still uses both legacy `/api/*` and V1 `/api/v1/*` envelopes. The frontend's extra `problem_slug` submission field is still ignored in favor of `slug`. The FE repository was only read, and its worktree remained clean.

### Environment variables

The following names and meanings are unchanged. The table includes optional provider and seed variables. `.env.example` now documents all of them; no real values are committed.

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

The six Google/Facebook names are read by computed names in `src/config.js`; a literal `process.env.NAME` scan alone will not see those, but the template includes them. No environment variable used by runtime code or scripts is absent from the template.

## Verification results

| Check | Before (`aab48af`) | After (`chore/cleanup-structure`) |
| --- | --- | --- |
| Install | `npm ci --no-audit --no-fund` passed; 82 packages | Fresh clone `npm ci` passed; 80 packages after unused dependency removal |
| Existing test script | `npm test`: 5/7 passed; 2 cookie-mode fixture failures | `npm test`: 11/11 passed, including new contract test |
| Independent legacy profile test | `node --test test/profiles.test.js`: 3/3 passed | Included in `npm test` and passed |
| HTTP without credentials | 30 requests covering 29 route patterns; DB unavailable | `npm run smoke:unconfigured`: 30/30 status and top-level-shape checks passed, including a final rerun |
| Runtime start | `npm start` listened with placeholder env; DB routes returned expected 500 | Fresh clean clone, `cp .env.example .env`, local placeholder secret, `npm start` listened on `PORT=39175`; health 500, problems 500, auth/me 401 with unchanged envelopes |
| Successful legacy response contract | Not in original suite | New isolated test passed on both untouched `upstream/main` and cleanup branch; covers health, list/detail, legacy profile, submission and metric insert |
| FE contract | FE route/field scan recorded in `docs/BASELINE.md` | Rechecked against `docs/API.md` and runtime diffs; no route, input field, envelope, or auth-format change found |
| Dependency audit | `npm audit --json`: 0 advisories | `npm audit --json`: 0 advisories |
| Deployment entry/config | `npm start` = `node server.js`; `PORT` default 3000 | Same script and port handling; `src/config.js` unchanged; no tracked Render config to compare |

The clean-clone run used placeholder local values and no live database. It proves install/start and failure-path setup, not live service operation. `npm run smoke:unconfigured` deliberately substitutes an unavailable database and checks the currently observable error paths. The manual success/failure steps for every endpoint are in `docs/SMOKE_TEST.md` and require a team-controlled database and provider credentials.

## Deployment notes

- Keep the existing Render start command `npm start`, entry `server.js`, port injection, branch choice, and dashboard build command. No deployment file was added and the dashboard settings were not available for inspection.
- Use the existing Aiven MySQL credentials and TLS CA behavior. No migration, table, column, seed, or connection setting changed. Do not run sample seeds against the live database.
- Keep the existing FE origin, frontend URL, JWT secret, provider credentials and callback registrations. The template contains placeholders only; it is not a source for production values.
- After merge and team deployment, run `docs/SMOKE_TEST.md` with a controlled account; especially verify sign-in across the GitHub Pages/Render boundary and one judged submission.

## Removed items with justification and evidence

| Item | Evidence | Result |
| --- | --- | --- |
| `cookie-parser` dependency | `rg` over tracked JS found no import or require; runtime parses cookies through its own helper in `src/utils/cookies.js`. | Removed from manifest and lockfile only. |
| `judgeStored` export in OnlineCompiler client | Search found only its definition and export; no route, backend caller, or FE use. The active judge method remains. | Removed the unused wrapper. |
| Raw OnlineCompiler response `console.log` | Only diagnostic output, no HTTP response or persistence consumer; it could expose hidden judge output in logs. | Removed the diagnostic statement. |
| Junk files / build output | `git ls-files` found no tracked `node_modules`, `.env`, logs, OS metadata, or named backup artifacts. | Nothing removed; ignore rules prevent future accidental tracking. |

No other file, route, dependency, or schema object was deleted. Historical `db_docs/` remains because its course context may still be useful. The package declares `ISC`, but no separate `LICENSE` was added because the team has not confirmed a license choice.

## Security and integration review

- Password creation/change uses `bcryptjs.hash(..., 12)`; private V1 routes use signed JWT session cookies. The same CORS allow-list and origin policy remain in place.
- The tracked tree has no `.env`; `.gitignore` ignores it. A heuristic scan across 26 historical commits found no tracked `.env`, private-key block, or recognizable hardcoded GH/OpenAI/API credential. The bundled `certs/ca.pem` is a public CA. This is not a guarantee about untracked local files or external dashboards. No known secret requires rotation from this review.
- The OnlineCompiler call is isolated in `src/services/onlinecompiler.js`, OAuth provider calls in `src/services/oauth-provider.js`, SMTP in `src/services/mail-service.js`, and the MySQL pool in `db.js` (kept there for existing imports). No provider, endpoint, key name, or success response changed.
- OAuth fetch already has a 10-second timeout. The OnlineCompiler client and SMTP/MySQL settings were left as they were because changing their timeout/error behavior could change submission and auth outcomes. Render cold starts and provider downtime remain limitations.

## Recommended behavior changes (not applied)

- Decide whether the two API envelope conventions should eventually converge; this would require a coordinated FE/BE change.
- Validate that `code` is a string before `Buffer.byteLength` in the legacy submission route; malformed authenticated input can currently reach an internal error path. Changing this would change status/error behavior.
- Add explicit OnlineCompiler, SMTP, and database timeouts only with coordinated failure-response tests. The current OnlineCompiler request has no explicit abort deadline.
- Review the cross-site production cookie flow with the deployed FE/browser combination and the legacy submission route's absence of the V1 origin middleware. Keep the current behavior until a coordinated security change is planned.
- Revisit the package `main` field (`db.js`) and a standalone license after the team decides whether either should change.

## Unverified items and risks

- No usable Aiven, OnlineCompiler, Google/Facebook, SMTP, or Render dashboard credentials were available. Live success paths, provider error paths, and the production browser cookie flow could not be exercised. They are not claimed as passed.
- The deployed Render build command and current dashboard environment were unavailable; only the tracked `npm start` contract and local clean-clone execution were verified.
- A local full MySQL integration run was unavailable. Static route/SQL inspection and the isolated repository/legacy-contract tests reduce risk but cannot replace the manual DB checklist.
- The baseline had two broken test fixtures; their fixes change test setup only. No runtime auth behavior was changed.

## Suggested next steps

- **P0:** Have a team member with disposable DB and provider access run `docs/SMOKE_TEST.md`, then verify the deployed FE sign-in and submission flow after merge.
- **P1:** Review the recommended validation, timeout, and origin/cookie questions as separate behavior-changing work with FE coordination.
- **P2:** Confirm the intended license and whether historical `db_docs/` should be archived later.

## Merge checklist

- [ ] Review the 18 small commits and the runtime diff, especially the import-path changes.
- [ ] On a disposable local DB, run `npm ci`, copy `.env.example`, configure real local values, migrate, run `npm test`, and follow `docs/SMOKE_TEST.md`.
- [ ] Confirm the Render dashboard build/start commands, branch, env names, and Aiven CA against the deployment notes.
- [ ] Merge through the team's normal review process; deploy, then smoke-test the production URL from the FE.

## Quality-bar status

The structure, template, README, API docs, lockfile, ignored files, and committed smoke tests are present. The no-service suite passes, and the start command is unchanged. The full “clone and run in under 15 minutes” and “all endpoint success paths pass” claims still require a disposable MySQL instance and provider credentials; they remain unchecked rather than assumed.
