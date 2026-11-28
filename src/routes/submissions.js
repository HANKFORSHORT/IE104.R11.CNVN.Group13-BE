const express = require('express');
const router = express.Router();
const db = require('../../db');
const { runTests } = require('../services/onlinecompiler');
const { executionMetrics } = require('../services/submission-metrics');
const requireAuth = require('../middlewares/require-auth');

function mapVerdict(rawResponse = {}) {
  if (rawResponse.compile_error) return 'CE';

  const verdict = String(rawResponse.verdict || '').trim().toLowerCase();
  const verdictMap = {
    accepted: 'AC', ac: 'AC',
    wrong_answer: 'WA', 'wrong answer': 'WA', wa: 'WA',
    time_limit_exceeded: 'TLE', 'time limit exceeded': 'TLE', tle: 'TLE',
    memory_limit_exceeded: 'MLE', 'memory limit exceeded': 'MLE', mle: 'MLE',
    runtime_error: 'RE', 'runtime error': 'RE', re: 'RE',
    compilation_error: 'CE', 'compilation error': 'CE', ce: 'CE',
    output_limit_exceeded: 'OLE', 'output limit exceeded': 'OLE', ole: 'OLE',
    internal_error: 'IE', 'internal error': 'IE', ie: 'IE',
  };
  if (verdictMap[verdict]) return verdictMap[verdict];

  if (
    typeof rawResponse.passed === 'number' &&
    typeof rawResponse.total === 'number' &&
    rawResponse.total > 0 &&
    rawResponse.passed === rawResponse.total
  ) return 'AC';

  if (Array.isArray(rawResponse.results) && rawResponse.results.length > 0) {
    const allPassed = rawResponse.results.every((test) =>
      test.passed === true || ['ac', 'accepted'].includes(String(test.status || test.verdict || '').toLowerCase()));
    if (allPassed) return 'AC';
  }

  return 'WA';
}

// POST /api/submissions  { slug, compiler, code }
router.post('/', requireAuth, async (req, res) => {
  const { slug, compiler, code } = req.body;
  if (!slug || !compiler || !code) {
    return res.status(400).json({ success: false, message: 'Thiếu slug, compiler hoặc code' });
  }
  if (Buffer.byteLength(code, 'utf8') > 256 * 1024) {
    return res.status(413).json({ success: false, message: 'Source quá lớn' });
  }

  try {
    const [[problem]] = await db.query(
      `SELECT problem_id FROM problems WHERE slug = ? AND visibility = 'public'`, [slug]);
    if (!problem) return res.status(404).json({ success: false, message: 'Không tìm thấy bài' });

    // `compiler` is supplied by the editor (usually the language slug). The
    // user ID always comes from the verified session, never from request data.
    const [[language]] = await db.query(
      `SELECT language_id FROM programming_languages
       WHERE is_active = TRUE AND (slug = ? OR name = ?) LIMIT 1`, [compiler, compiler]);
    if (!language) return res.status(400).json({ success: false, message: 'Ngôn ngữ không hợp lệ' });

    const [insert] = await db.query(
      `INSERT INTO submissions
         (user_id, problem_id, language_id, source_code, code_size_bytes, status)
       VALUES (?, ?, ?, ?, ?, 'queued')`,
      [req.auth.userId, problem.problem_id, language.language_id, code, Buffer.byteLength(code, 'utf8')]);
    const submissionId = String(insert.insertId);

    try {
      // The judge receives at most ten cases from this database query.
      const [cases] = await db.query(
        `SELECT input_data AS input, expected_output
         FROM test_cases WHERE problem_id = ? ORDER BY display_order LIMIT 10`,
        [problem.problem_id]);
      const result = await runTests({ compiler, code, tests: cases });

      const verdict = mapVerdict(result);
      const totalTests = typeof result.total === 'number'
        ? result.total
        : Array.isArray(result.tests) ? result.tests.length : cases.length;

      const passedTests = typeof result.passed === 'number'
        ? result.passed
        : Array.isArray(result.tests)
          ? result.tests.filter((t) => String(t.verdict || '').toLowerCase() === 'accepted').length
          : (verdict === 'AC' ? totalTests : 0);

      const { runtimeMs, memoryKb } = executionMetrics(result);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query(
          `INSERT INTO executions
             (submission_id, status, verdict, total_score, max_score,
              total_execution_time_ms, peak_memory_kb, \`trigger\`, completed_at)
           VALUES (?, 'completed', ?, ?, ?, ?, ?, 'initial', UTC_TIMESTAMP(3))`,
          [submissionId, verdict, passedTests, totalTests, runtimeMs, memoryKb]);

        await connection.query(
          `UPDATE submissions SET status = 'completed', verdict = ?, score = ? WHERE submission_id = ?`,
          [verdict, passedTests, submissionId]);

        await connection.query(
          'INSERT INTO user_problem_stats ' +
          '(user_id, problem_id, best_score, first_ac_at, attempt_count) ' +
          "VALUES (?, ?, ?, IF(? = 'AC', UTC_TIMESTAMP(3), NULL), 1) " +
          'ON DUPLICATE KEY UPDATE ' +
          'best_score = GREATEST(best_score, VALUES(best_score)), ' +
          'first_ac_at = COALESCE(first_ac_at, VALUES(first_ac_at)), ' +
          'attempt_count = attempt_count + 1',
          [req.auth.userId, problem.problem_id, passedTests, verdict]);

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      // Do not return test inputs or outputs to the submitter.
      res.json({
        success: true,
        data: {
          submissionId,
          verdict,
          score: passedTests,
          maxScore: totalTests
        }
      });
    } catch (err) {
      await db.query(`UPDATE submissions SET status = 'failed' WHERE submission_id = ?`, [submissionId]);
      throw err;
    }
  } catch (err) {
    console.error('Lỗi chấm bài:', err);
    res.status(err.status === 401 ? 502 : 500).json({ success: false, message: 'Lỗi chấm bài' });
  }
});

module.exports = router;
