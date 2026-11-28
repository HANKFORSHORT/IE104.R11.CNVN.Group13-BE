const express = require('express');
const router = express.Router();
const db = require('../db');
const { runTests } = require('../services/onlinecompiler');
const requireAuth = require('../src/middlewares/require-auth');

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
      // Lấy test từ DB của mình (giới hạn 10 test/lần gọi)
      const [cases] = await db.query(
        `SELECT input_data AS input, expected_output
         FROM test_cases WHERE problem_id = ? ORDER BY display_order LIMIT 10`,
        [problem.problem_id]);
      const result = await runTests({ compiler, code, tests: cases });

      console.log('OnlineCompiler raw response:', JSON.stringify(result, null, 2));

      // Chỉ có 2 trạng thái: qua hết test -> AC (100đ), trượt -> WA (0đ)
      const isAC =
        result.verdict === 'AC' ||
        result.verdict === 'Accepted' ||
        (Array.isArray(result.results) &&
          result.results.length > 0 &&
          result.results.every((r) => r.passed === true || r.status === 'AC' || r.verdict === 'AC'));

      const verdict = isAC ? 'AC' : 'WA';
      const score = isAC ? 100 : 0;

      await db.query(
        `UPDATE submissions SET status = 'completed', verdict = ?, score = ? WHERE submission_id = ?`,
        [verdict, score, submissionId]);

      // Chỉ trả verdict/score, không trả input/output của test ẩn
      res.json({ success: true, data: { submissionId, verdict, score } });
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
