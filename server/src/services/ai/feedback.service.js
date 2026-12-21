const pool = require('../../config/database');
const eventBus = require('../../events/eventBus');

async function recordFeedback(userId, { feature, rating, comment = null }) {
  const res = await pool.query(
    `INSERT INTO ai_feedback (user_id, feature, rating, comment)
     VALUES ($1, $2, $3, $4)
     RETURNING id, feature, rating, comment, created_at`,
    [userId, feature, rating, comment]
  );

  eventBus.emit('ai.feedback_recorded', { userId, feature, rating });
  return res.rows[0];
}

async function getFeedbackStats(userId) {
  const res = await pool.query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE rating = 'helpful')::int AS helpful
     FROM ai_feedback
     WHERE user_id = $1`,
    [userId]
  );
  const total = res.rows[0]?.total || 0;
  const helpful = res.rows[0]?.helpful || 0;
  return {
    total,
    helpful,
    satisfactionRate: total > 0 ? Math.round((helpful / total) * 100) : null
  };
}

module.exports = {
  recordFeedback,
  getFeedbackStats
};
