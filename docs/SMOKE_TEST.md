# Manual smoke test checklist

Use this checklist on a disposable local database with migrations applied, a test problem with at least one test case, and a team-controlled test account. Run the same requests before merging and after deployment. Record each HTTP status, top-level JSON keys, error code, and any changed response fields. The automated `npm run smoke:unconfigured` covers unauthenticated/error shapes for every mounted route without connecting to services; `npm test` exercises success paths with in-memory repositories. The live database, OAuth, SMTP and judge success paths still need this manual check because no credentials are stored in the repository.

## Preparation

- Follow the README setup; verify `GET /api/health` returns 200 with `database: "connected"` on the disposable database.
- Set `API=http://localhost:3000` and `ORIGIN=http://localhost:5500` in your shell, or substitute the deployed URLs. Save login cookies in `/tmp/astra-smoke-cookies.txt`, never inside the repository.
- Pick an existing public problem slug, public username, authenticated account, and notification ID. Use a test account that can be modified or reset.
- For `POST`, `PATCH` and other V1 writes, send `Origin: $ORIGIN` and JSON `Content-Type`; send cookies with `-b /tmp/astra-smoke-cookies.txt` where indicated.
- Do not run the write cases on a real user's account or use the production database for sample seeds.

## Route-by-route checks

| Method/path | Success check | One failure check |
| --- | --- | --- |
| GET `/api/health` | 200 `status:ok`, `database:connected` | Stop a disposable local DB: 500 `{status,message}` |
| GET `/api/problems` | 200 `{success:true,data:[...]}` | Disposable local DB offline: 500 `{success:false,message}` |
| GET `/api/problems/:slug` | 200 problem detail with tags, languages, samples, editorial | Unknown slug: 404 legacy error |
| POST `/api/submissions` | Signed in; valid slug/compiler/code: 200 `{success:true,data:{submissionId,verdict,score}}`; then verify account history | Without cookie: 401 `UNAUTHENTICATED`; oversized source: 413 after sign-in |
| GET `/api/profiles/:handle` | Public handle: 200 legacy profile fields | Invalid or private handle: 404 legacy error |
| POST `/api/v1/auth/register` | New test email/username: 201 `{data:authUser}`, session cookie | Duplicate username: 409 `USERNAME_TAKEN`; invalid body: 400 |
| POST `/api/v1/auth/login` | Known test credentials: 200 `{data:authUser}`, session cookie | Wrong password: 401 `INVALID_CREDENTIALS` |
| POST `/api/v1/auth/logout` | With cookie: 200 `{data:{signedOut:true}}`; `/auth/me` becomes 401 | Disallowed `Origin`: 403 `ORIGIN_FORBIDDEN` |
| POST `/api/v1/auth/forgot-password` | With SMTP configured: 200 same generic `{data:{message}}` for known and unknown email; test email arrives only for known account | Bad email: 400 `INVALID_EMAIL`; unavailable SMTP: 503 |
| POST `/api/v1/auth/reset-password` | Valid token from team-controlled reset email: 200 `{data:{passwordUpdated:true}}` | Reused/invalid token: 400 `INVALID_RESET_TOKEN` |
| POST `/api/v1/auth/change-password` | Signed in, current/new password: 200 `{data:{changed:true}}` | No cookie: 401; wrong current password: 403 |
| GET `/api/v1/auth/me` | With valid cookie: 200 `{data:authUser}` | No cookie or after logout: 401 `UNAUTHENTICATED` |
| GET `/api/v1/auth/google` | Configured provider: 302 to Google with OAuth state cookie | Unconfigured provider: 503 `OAUTH_UNAVAILABLE` |
| GET `/api/v1/auth/google/link` | Signed in, configured: 302 to Google | No cookie: 401 |
| GET `/api/v1/auth/google/callback` | Complete real test login/link flow: 302 to frontend | Missing/invalid state: 302 to frontend login with `auth_error=OAUTH_STATE_INVALID` |
| GET `/api/v1/auth/facebook` | Configured provider: 302 to Facebook | Unconfigured provider: 503 `OAUTH_UNAVAILABLE` |
| GET `/api/v1/auth/facebook/link` | Signed in, configured: 302 to Facebook | No cookie: 401 |
| GET `/api/v1/auth/facebook/callback` | Complete real test login/link flow: 302 to frontend | Missing/invalid state: 302 to frontend login with `auth_error=OAUTH_STATE_INVALID` |
| GET `/api/v1/me` | Signed in: 200 own profile with email, linked providers, settings | No cookie: 401 |
| PATCH `/api/v1/me` | Signed in; change a safe profile field: 200 updated own profile | Invalid field: 400 `INVALID_PROFILE`; no cookie: 401 |
| PATCH `/api/v1/me/settings` | Signed in; set a boolean or theme: 200 own profile | Unknown setting: 400 `INVALID_SETTINGS` |
| GET `/api/v1/me/submissions` | Signed in: 200 `{data:{items,nextCursor}}`; check `runtimeMs,memoryKb` on new judged record | No cookie: 401; `limit=0`: 400 `INVALID_LIMIT` |
| GET `/api/v1/me/solved` | Signed in: 200 paginated items | No cookie: 401; invalid cursor: 400 |
| GET `/api/v1/me/notifications` | Signed in: 200 paginated items | No cookie: 401; `limit=101`: 400 |
| PATCH `/api/v1/me/notifications/:id` | Own notification: 200 `{data:{id,read:true}}` | Unknown ID: 404 `NOTIFICATION_NOT_FOUND` |
| POST `/api/v1/me/notifications/read-all` | Signed in: 200 `{data:{updated}}` | No cookie: 401 |
| GET `/api/v1/rankings` | 200 `{data:{items:[ranking]}}` anonymously and signed in | Disposable local DB offline: 500 V1 error |
| GET `/api/v1/users/:username` | Public account: 200 `{data:publicProfile}` | Missing/private account: 404 `USER_NOT_FOUND` |
| GET `/api/v1/users/:username/solved` | Public account: 200 paginated items | Missing/private account: 404 `USER_NOT_FOUND` |

The V1 `authUser`, `publicProfile`, `submission`, `ranking`, and other item field sets are listed in [API.md](API.md). Check those fields against the current frontend pages after the backend passes this checklist. A historical submission can have `runtimeMs: null` and `memoryKb: null`; do not invent measurements. A compilation error or hidden test can also have no recorded measurement.

## Useful curl examples

```sh
curl -i "$API/api/health"
curl -i "$API/api/problems"
curl -i "$API/api/problems/YOUR_PUBLIC_SLUG"
curl -i -c /tmp/astra-smoke-cookies.txt -H "Origin: $ORIGIN" \
  -H 'Content-Type: application/json' \
  -d '{"email":"YOUR_TEST_EMAIL","password":"YOUR_TEST_PASSWORD"}' \
  "$API/api/v1/auth/login"
curl -i -b /tmp/astra-smoke-cookies.txt "$API/api/v1/me"
curl -i -b /tmp/astra-smoke-cookies.txt "$API/api/v1/me/submissions?limit=10"
```

For OAuth, use the browser and provider test accounts rather than constructing callback state by hand. For SMTP, use a team-owned inbox. For OnlineCompiler, submit a known accepted solution and an intentionally wrong one, then compare verdict/score and the new submission's measured runtime/memory. Inspect Render logs if a third-party service times out or rejects the request. Record any divergence in the merge review before changing live configuration.
