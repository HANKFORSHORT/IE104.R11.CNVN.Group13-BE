# Astra backend API

The backend keeps two response conventions because the frontend uses both. Paths and examples below describe the code on this branch; they are not proposals to change the API.

## Common rules

- API base: `http://localhost:3000` locally; the deployed frontend points at `https://ie104-r11-cnvn-group13-be.onrender.com`.
- Browser calls use `credentials: include`. A signed, HttpOnly cookie authenticates private routes. The cookie is `astra_session` in development and `__Host-astra_session` in production; the server changes `Secure` and `SameSite` accordingly.
- Every non-GET/HEAD/OPTIONS request under `/api/v1` needs an `Origin` present in `FRONTEND_ORIGIN` or `FRONTEND_ORIGINS`; otherwise it returns 403 `ORIGIN_FORBIDDEN`. Legacy `/api/submissions` is outside that middleware but still requires a valid session.
- V1 success: `{ "data": ... }`. V1 error: `{ "error": { "code": "...", "message": "..." } }`.
- Legacy success: `{ "success": true, "data": ... }`. Legacy error: `{ "success": false, "message": "..." }`, except authentication failures handled by the shared V1 error middleware.
- Database and third-party errors can return 500, 502 or 503 as described in the route table. These are existing behaviors.

## Routes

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

The table lists application statuses, not proxy outages or Express's default 404 for an unknown route. A V1 malformed JSON body returns 400 `INVALID_JSON`. Pagination uses `limit` 1–100 (default 50) and opaque `nextCursor`; pass the cursor back unchanged.

## Response fields used by the frontend

- `authUser`: `id` (string), `username`, `email`, `displayName`, `avatarUrl`, `emailVerified`.
- `publicProfile`: `id`, `username`, `displayName`, `bio`, `avatarUrl`, `country`, `region`, `rating`, `maxRating`, `createdAt`, `solvedCount`, `submissionCount`, `activity`, `achievements`.
- `ownProfile`: public fields plus `email`, `linkedProviders`, `settings` (`theme`, `defaultLanguageId`, `isSourcePublic`, `isProfilePublic`, `isEmailNotificationEnabled`, `isSiteNotificationEnabled`).
- `problemSummary`: `number`, `slug`, `name`, `difficulty`, `topics`, `solve_rate`.
- `problemDetail`: database problem columns (`problem_id`, `slug`, `title`, `description`, `input_format`, `output_format`, `constraints_text`, `source`, `difficulty`, `difficulty_rating`, `time_limit_ms`, `memory_limit_mb`, `checker_type`) plus `tags`, `languages`, `samples`, `editorial`.
- `submission`: `id`, `problemSlug`, `problemTitle`, `language`, `status`, `verdict`, `score`, `sizeBytes`, `submittedAt`, `runtimeMs`, `memoryKb`. Metrics can be null for historical submissions or results without measurements.
- `solved`: `problemSlug`, `title`, `difficulty`, `firstAcceptedAt`.
- `notification`: `id`, `type`, `title`, `body`, `linkPath`, `readAt`, `createdAt`.
- `ranking`: `username`, `displayName`, `country`, `region`, `rating`, `solvedCount`, `friend`.
- `legacyProfile`: `handle`, `displayName`, `bio`, `countryCode`, `region`, `avatarUrl`, `rating`, `maxRating`, `solved`, `submissionsTotal`, `activity`, `achievements`.

## Request examples

Register using the local frontend origin, then reuse the returned cookie. Use a disposable local database for these examples.

```sh
curl -i -c /tmp/astra-cookies.txt -H 'Origin: http://localhost:5500' \
  -H 'Content-Type: application/json' \
  -d '{"username":"sam_lee","email":"sam@example.com","password":"a-long-private-password"}' \
  http://localhost:3000/api/v1/auth/register

curl -i -b /tmp/astra-cookies.txt http://localhost:3000/api/v1/me

curl -i -b /tmp/astra-cookies.txt 'http://localhost:3000/api/v1/me/submissions?limit=10'
```

Submit a solution only after configuring `ONLINECOMPILER_API_KEY` and creating a real problem with test cases:

```sh
curl -i -b /tmp/astra-cookies.txt -H 'Content-Type: application/json' \
  -d '{"slug":"a-plus-b","compiler":"g++-15","code":"#include <iostream>\nint main(){int a,b;std::cin>>a>>b;std::cout<<a+b;}"}' \
  http://localhost:3000/api/submissions
```

The frontend currently sends an additional `problem_slug` field, which this endpoint ignores. The code itself uses `slug`. The submission response includes the verdict and score; account history includes runtime and memory when the judge returned measurements.
