'use strict';
process.env.NODE_ENV = 'development';
process.env.DB_HOST = 'localhost';
process.env.FRONTEND_ORIGIN = 'http://localhost:5500';
process.env.FRONTEND_URL = 'http://localhost:5500/';
process.env.JWT_SECRET = 'test-only-secret-with-more-than-thirty-two-bytes';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../db');
const auth = require('../src/services/auth-service');
const compiler = require('../src/services/onlinecompiler');

const statements = [];
const transactions = [];
const detail = { problem_id: 1, slug: 'a-plus-b', title: 'A + B',
  description: 'Add two integers', input_format: 'two integers', output_format: 'sum',
  constraints_text: null, source: null, difficulty: 'easy', difficulty_rating: 800,
  time_limit_ms: 1000, memory_limit_mb: 256, checker_type: 'exact' };
pool.query = async (sql, params = []) => {
  const statement = String(sql).replace(/\s+/g, ' ').trim();
  statements.push({ statement, params });
  if (statement === 'SELECT 1 AS ok') return [[{ ok: 1 }]];
  if (statement.includes('FROM problems p') && statement.includes('solve_rate')) {
    return [[{ number: 1, slug: 'a-plus-b', name: 'A + B', difficulty: 'easy',
      topics: [], solve_rate: 50 }]];
  }
  if (statement.includes('FROM problems WHERE slug = ?') && statement.includes('description')) {
    return [params[0] === 'a-plus-b' ? [detail] : []];
  }
  if (statement.startsWith('SELECT problem_id FROM problems WHERE slug = ?')) {
    return [params[0] === 'a-plus-b' ? [{ problem_id: 1 }] : []];
  }
  if (statement.includes('FROM tags t JOIN problem_tags')) return [[{ slug: 'math', name: 'Math' }]];
  if (statement.includes('FROM programming_languages pl JOIN problem_languages')) {
    return [[{ language_id: 2, name: 'C++20', slug: 'g++-15', compiler_version: '15' }]];
  }
  if (statement.includes('FROM test_cases') && statement.includes('is_sample = 1')) {
    return [[{ test_case_id: 4, input_data: '1 2', expected_output: '3', display_order: 1 }]];
  }
  if (statement.includes('FROM editorials')) return [[]];
  if (statement.includes('FROM programming_languages WHERE is_active')) {
    return [params[0] === 'g++-15' ? [{ language_id: 2 }] : []];
  }
  if (statement.startsWith('INSERT INTO submissions')) return [{ insertId: 17 }];
  if (statement.includes('FROM test_cases') && statement.includes('AS input')) {
    return [[{ input: '1 2', expected_output: '3' }]];
  }
  if (statement.startsWith('INSERT INTO executions')) return [{ insertId: 25 }];
  if (statement.startsWith('INSERT INTO user_problem_stats')) return [{ affectedRows: 1 }];
  if (statement.startsWith('UPDATE submissions')) return [{ affectedRows: 1 }];
  if (statement.includes('FROM users u LEFT JOIN user_settings')) {
    return [params[0] === 'sam_lee' ? [{ user_id: 7, handle: 'sam_lee',
      display_name: 'Sam Lee', bio: null, country_code: 'VN', region: null,
      avatar_url: null, rating: 1200, max_rating: 1300 }] : []];
  }
  if (statement.includes('COUNT(*) AS solved')) return [[{ solved: 2 }]];
  if (statement.includes('COUNT(*) AS total FROM submissions')) return [[{ total: 3 }]];
  if (statement.includes('DATE_FORMAT(submitted_at')) return [[]];
  if (statement.includes('FROM user_achievements')) return [[]];
  throw new Error(`Unexpected SQL in legacy contract test: ${statement.slice(0, 80)}`);
};
pool.getConnection = async () => ({
  beginTransaction: async () => { transactions.push('begin'); },
  query: pool.query,
  commit: async () => { transactions.push('commit'); },
  rollback: async () => { transactions.push('rollback'); },
  release: () => { transactions.push('release'); }
});
auth.authenticate = async (req) => req.headers.cookie === 'astra_session=test-session'
  ? { userId: 7, user: { id: '7' } } : null;
let judgeResult = { verdict: 'accepted', tests: [
  { verdict: 'accepted', time: '0.015', memory: '9000' }
] };
compiler.runTests = async () => judgeResult;
const app = require('../server');

test('legacy routes retain frontend response shapes and judged submission writes', async () => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async (path) => {
    const response = await fetch(base + path);
    return { status: response.status, body: await response.json() };
  };
  try {
    assert.equal((await get('/api/health')).body.database, 'connected');
    const list = await get('/api/problems');
    assert.equal(list.status, 200);
    assert.deepEqual(Object.keys(list.body).sort(), ['data', 'success']);
    assert.equal(list.body.data[0].slug, 'a-plus-b');
    const problem = await get('/api/problems/a-plus-b');
    assert.equal(problem.status, 200);
    assert.equal(problem.body.data.title, 'A + B');
    assert.equal(problem.body.data.tags[0].slug, 'math');
    assert.equal(problem.body.data.languages[0].slug, 'g++-15');
    assert.equal(problem.body.data.samples.length, 1);
    assert.equal(problem.body.data.editorial, null);
    assert.equal((await get('/api/problems/missing')).status, 404);
    const profile = await get('/api/profiles/sam_lee');
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.handle, 'sam_lee');
    assert.equal(profile.body.data.solved, 2);
    assert.equal(profile.body.data.submissionsTotal, 3);
    assert.equal(profile.body.data.email, undefined);
    assert.equal((await get('/api/profiles/bad!')).status, 404);

    const payload = { slug: 'a-plus-b', compiler: 'g++-15', code: 'int main() {}' };
    const submit = async (body, cookie) => {
      const response = await fetch(base + '/api/submissions', {
        method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body)
      });
      return { status: response.status, body: await response.json() };
    };
    assert.equal((await submit(payload)).status, 401);
    const judged = await submit(payload, 'astra_session=test-session');
    assert.equal(judged.status, 200);
    assert.deepEqual(judged.body, { success: true,
      data: { submissionId: '17', verdict: 'AC', score: 1, maxScore: 1 } });
    const execution = statements.find(({ statement }) => statement.startsWith('INSERT INTO executions'));
    assert.deepEqual(execution.params, ['17', 'AC', 1, 1, 15, 9000]);
    const stats = statements.find(({ statement }) => statement.startsWith('INSERT INTO user_problem_stats'));
    assert.deepEqual(stats.params, [7, 1, 1, 'AC']);
    assert.deepEqual(transactions, ['begin', 'commit', 'release']);

    judgeResult = { verdict: 'wrong_answer', passed: 0, total: 1, tests: [
      { verdict: 'wrong_answer', time: '0.020', memory: '8000' }
    ] };
    const incorrect = await submit(payload, 'astra_session=test-session');
    assert.equal(incorrect.status, 200);
    assert.deepEqual(incorrect.body.data, {
      submissionId: '17', verdict: 'WA', score: 0, maxScore: 1
    });
    const statsWrites = statements.filter(({ statement }) =>
      statement.startsWith('INSERT INTO user_problem_stats'));
    assert.deepEqual(statsWrites[1].params, [7, 1, 0, 'WA']);
    assert.deepEqual(transactions, [
      'begin', 'commit', 'release', 'begin', 'commit', 'release'
    ]);
    assert.equal((await submit({ ...payload, slug: 'missing' }, 'astra_session=test-session')).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
