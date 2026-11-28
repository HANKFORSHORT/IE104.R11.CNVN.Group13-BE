'use strict';
// Route and error-shape smoke test that never connects to real services.
process.env.NODE_ENV = 'development';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_USER = 'smoke';
process.env.DB_PASSWORD = 'smoke';
process.env.DB_NAME = 'smoke';
process.env.FRONTEND_ORIGIN = 'http://localhost:5500';
process.env.FRONTEND_URL = 'http://localhost:5500/';
process.env.JWT_SECRET = 'smoke-test-secret-with-more-than-thirty-two-bytes';
for (const name of ['FRONTEND_ORIGINS', 'DB_SSL_CA_PATH', 'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET', 'GOOGLE_CALLBACK_URL', 'FACEBOOK_APP_ID',
  'FACEBOOK_CLIENT_SECRET', 'FACEBOOK_CALLBACK_URL']) delete process.env[name];

const assert = require('node:assert/strict');
const pool = require('../db');
const unavailable = async () => { throw Object.assign(new Error('smoke database unavailable'), { code: 'ECONNREFUSED' }); };
pool.query = unavailable;
pool.execute = unavailable;
const app = require('../server');

const cases = [
  ['GET', '/api/health', 500, 'message,status'],
  ['GET', '/api/problems', 500, 'message,success'],
  ['GET', '/api/problems/example', 500, 'message,success'],
  ['POST', '/api/submissions', 401, 'error', 'UNAUTHENTICATED'],
  ['GET', '/api/profiles/bad!', 404, 'message,success'],
  ['GET', '/api/profiles/example', 500, 'message,success'],
  ['POST', '/api/v1/auth/register', 400, 'error', 'INVALID_USERNAME'],
  ['POST', '/api/v1/auth/login', 400, 'error', 'INVALID_EMAIL'],
  ['POST', '/api/v1/auth/logout', 200, 'data'],
  ['POST', '/api/v1/auth/forgot-password', 400, 'error', 'INVALID_EMAIL'],
  ['POST', '/api/v1/auth/reset-password', 400, 'error', 'INVALID_RESET_TOKEN'],
  ['POST', '/api/v1/auth/change-password', 401, 'error', 'UNAUTHENTICATED'],
  ['GET', '/api/v1/auth/me', 401, 'error', 'UNAUTHENTICATED'],
  ['GET', '/api/v1/auth/google', 503, 'error', 'OAUTH_UNAVAILABLE'],
  ['GET', '/api/v1/auth/google/link', 401, 'error', 'UNAUTHENTICATED'],
  ['GET', '/api/v1/auth/google/callback', 302, ''],
  ['GET', '/api/v1/auth/facebook', 503, 'error', 'OAUTH_UNAVAILABLE'],
  ['GET', '/api/v1/auth/facebook/link', 401, 'error', 'UNAUTHENTICATED'],
  ['GET', '/api/v1/auth/facebook/callback', 302, ''],
  ['GET', '/api/v1/me', 401, 'error', 'UNAUTHENTICATED'],
  ['PATCH', '/api/v1/me', 401, 'error', 'UNAUTHENTICATED'],
  ['PATCH', '/api/v1/me/settings', 401, 'error', 'UNAUTHENTICATED'],
  ['GET', '/api/v1/me/submissions', 401, 'error', 'UNAUTHENTICATED'],
  ['GET', '/api/v1/me/solved', 401, 'error', 'UNAUTHENTICATED'],
  ['GET', '/api/v1/me/notifications', 401, 'error', 'UNAUTHENTICATED'],
  ['PATCH', '/api/v1/me/notifications/1', 401, 'error', 'UNAUTHENTICATED'],
  ['POST', '/api/v1/me/notifications/read-all', 401, 'error', 'UNAUTHENTICATED'],
  ['GET', '/api/v1/rankings', 500, 'error', 'INTERNAL_ERROR'],
  ['GET', '/api/v1/users/example', 500, 'error', 'INTERNAL_ERROR'],
  ['GET', '/api/v1/users/example/solved', 500, 'error', 'INTERNAL_ERROR']
];

(async () => {
  const previousError = console.error;
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    console.error = () => {}; // Expected database errors are asserted below.
    for (const [method, path, status, keys, code] of cases) {
      const response = await fetch(base + path, {
        method,
        headers: { Origin: 'http://localhost:5500',
          ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }) },
        body: method === 'GET' ? undefined : '{}',
        redirect: 'manual'
      });
      const body = await response.json().catch(() => null);
      assert.equal(response.status, status, `${method} ${path} status`);
      assert.equal(body ? Object.keys(body).sort().join(',') : '', keys, `${method} ${path} shape`);
      if (code) assert.equal(body.error.code, code, `${method} ${path} error code`);
    }
    process.stdout.write(`PASS ${cases.length} route and response-shape checks\n`);
  } finally {
    console.error = previousError;
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
