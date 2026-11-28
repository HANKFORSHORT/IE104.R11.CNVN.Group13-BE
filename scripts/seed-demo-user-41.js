'use strict';

// Re-runnable fixture for the existing Heng account; never changes credentials.
const pool = require('../db');
const USER_ID = 41;
const MARKER = 'ASTRA_DEMO_USER_41:v1';
const examples = [
  ['a-plus-b', 'AC', 12],
  ['lc-20-valid-parentheses', 'AC', 10],
  ['lc-21-merge-two-sorted-lists', 'AC', 8],
  ['lc-26-remove-duplicates-from-sorted-array', 'AC', 6],
  ['lc-27-remove-element', 'AC', 4],
  ['lc-28-find-first-occurrence', 'WA', 2]
];

async function first(db, sql, args) {
  const [rows] = await db.execute(sql, args);
  return rows[0] || null;
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seed is disabled in production');
  const local = ['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST);
  if (!local && process.env.ALLOW_REMOTE_DEMO_SEED !== '1') {
    throw new Error('Remote demo seed requires ALLOW_REMOTE_DEMO_SEED=1');
  }
  const db = await pool.getConnection();
  try {
    await db.query("SET time_zone = '+00:00'");
    await db.beginTransaction();
    const user = await first(db,
      'SELECT handle, display_name, status FROM users WHERE user_id = ? FOR UPDATE', [USER_ID]);
    if (!user || user.status !== 'active' ||
        !(/^heng/i.test(user.handle) || /^heng/i.test(user.display_name || ''))) {
      throw new Error('User 41 is not the active Heng account; no demo data was written');
    }
    await db.execute(
      `UPDATE users SET bio = COALESCE(NULLIF(bio, ''), ?),
       country_code = COALESCE(country_code, 'VN'), region = COALESCE(region, 'apac'),
       rating = IF(rating = 0, 1850, rating), max_rating = GREATEST(max_rating, 1850)
       WHERE user_id = ?`,
      ['Practicing algorithms and building a steady contest habit.', USER_ID]);
    const language = await first(db,
      "SELECT language_id FROM programming_languages WHERE slug = 'cpp20' AND is_active = TRUE", []);
    if (!language) throw new Error('C++20 language is required');

    const accepted = [];
    for (const [slug, verdict, daysAgo] of examples) {
      const problem = await first(db,
        "SELECT problem_id FROM problems WHERE slug = ? AND visibility = 'public' AND is_active = TRUE", [slug]);
      if (!problem) throw new Error(`Public problem missing: ${slug}`);
      const source = `// ${MARKER}:${slug}:${verdict}\n// Illustrative history for the Heng demo account.\n`;
      let submission = await first(db,
        'SELECT submission_id, submitted_at FROM submissions WHERE user_id = ? AND source_code = ? LIMIT 1',
        [USER_ID, source]);
      if (!submission) {
        const at = new Date(Date.now() - daysAgo * 86400000);
        const [result] = await db.execute(
          `INSERT INTO submissions (user_id, problem_id, language_id, source_code,
           code_size_bytes, status, verdict, score, submitted_at)
           VALUES (?, ?, ?, ?, ?, 'completed', ?, ?, ?)`,
          [USER_ID, problem.problem_id, language.language_id, source,
            Buffer.byteLength(source), verdict, verdict === 'AC' ? 100 : 0, at]);
        submission = { submission_id: result.insertId, submitted_at: at };
      }
      const stat = await first(db,
        'SELECT user_id FROM user_problem_stats WHERE user_id = ? AND problem_id = ?',
        [USER_ID, problem.problem_id]);
      if (!stat) await db.execute(
        `INSERT INTO user_problem_stats
         (user_id, problem_id, best_score, first_ac_at, attempt_count)
         VALUES (?, ?, ?, ?, 1)`,
        [USER_ID, problem.problem_id, verdict === 'AC' ? 100 : 0,
          verdict === 'AC' ? submission.submitted_at : null]);
      if (verdict === 'AC') accepted.push({ ...submission, problem_id: problem.problem_id });
    }

    const badges = [
      ['first-light', 'First Light', 'A first accepted solution on Astra.',
        'Solve one public problem.', 'images/badge-first-light.svg', accepted[0]],
      ['five-solves', 'Five Solves', 'Five different problems solved.',
        'Solve five public problems.', 'images/badge-five-solves.svg', accepted[4]]
    ];
    for (const [code, name, description, requirement, image, evidence] of badges) {
      await db.execute(
        `INSERT INTO achievements (code, name, description, requirement, image_path)
         VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE image_path = VALUES(image_path)`,
        [code, name, description, requirement, image]);
      const achievement = await first(db,
        'SELECT achievement_id FROM achievements WHERE code = ?', [code]);
      await db.execute(
        `INSERT INTO user_achievements
         (user_id, achievement_id, evidence_submission_id, evidence_problem_id, earned_at)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE user_achievement_id = user_achievement_id`,
        [USER_ID, achievement.achievement_id, evidence.submission_id,
          evidence.problem_id, evidence.submitted_at]);
    }

    const notices = [
      ['system', 'Welcome to Astra', 'Your practice profile is ready.', 'profile.html'],
      ['submission', 'First solution accepted', 'Your A + B solution was accepted.', 'solved.html'],
      ['achievement', 'First Light unlocked', 'You earned your first achievement.', 'achievements.html?tab=achievements'],
      ['achievement', 'Five Solves unlocked', 'You solved five different problems.', 'achievements.html?tab=achievements']
    ];
    for (const [type, title, body, link] of notices) {
      const exists = await first(db,
        'SELECT notification_id FROM notifications WHERE user_id = ? AND title = ? AND body = ? LIMIT 1',
        [USER_ID, title, body]);
      if (!exists) await db.execute(
        'INSERT INTO notifications (user_id, type, title, body, link_path) VALUES (?, ?, ?, ?, ?)',
        [USER_ID, type, title, body, link]);
    }
    const [friends] = await db.execute(
      "SELECT user_id FROM users WHERE handle IN ('minhtran', 'khangle', 'sora_t') AND email LIKE '%@example.invalid'");
    for (const friend of friends) await db.execute(
      'INSERT IGNORE INTO user_follows (follower_id, followee_id) VALUES (?, ?)',
      [USER_ID, friend.user_id]);

    await db.commit();
    process.stdout.write('Demo data for user 41 is ready.\n');
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
    await pool.end();
  }
}
main().catch((error) => {
  process.stderr.write(`Demo seed failed: ${error.code || error.message}\n`);
  process.exitCode = 1;
});
