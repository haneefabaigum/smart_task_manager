const pool = require('../../config/database');
const { generateCompletion } = require('./ai-provider.service');
const { logAiUsage } = require('./task-generation.service');
const { getCached, setCached } = require('./ai-cache.service');

function buildTwinSummaryFallback(profile) {
  if (profile.completedCount === 0) {
    return 'Your AI Productivity Twin is warming up. Complete a few tasks to unlock personalized peak-time, estimation, and velocity insights.';
  }
  const parts = [];
  if (profile.peakDay) {
    parts.push(`Your peak completion day is ${profile.peakDay} (${profile.peakTimeWindow || 'steady'} focus).`);
  }
  if (profile.weeklyVelocity > 0) {
    parts.push(`Your 7-day pace is ${profile.weeklyVelocity} tasks/day.`);
  }
  if (profile.topCategory) {
    parts.push(`Strongest category: ${profile.topCategory}.`);
  }
  return parts.join(' ') || 'Keep completing tasks to refine your Productivity Twin profile.';
}

async function getProductivityTwin(userId) {
  const cacheKey = `user:${userId}:twin`;
  const cached = getCached(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const [countsRes, dayRes, windowRes, catRes, calibRes] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'done')::int AS completed_count,
         COUNT(*) FILTER (WHERE status = 'done' AND completed_at >= CURRENT_DATE - INTERVAL '7 days')::int AS completed_7d
       FROM tasks
       WHERE user_id = $1`,
      [userId]
    ),
    pool.query(
      `SELECT TRIM(TO_CHAR(completed_at, 'Day')) AS day_name, COUNT(*)::int AS cnt
       FROM tasks
       WHERE user_id = $1 AND status = 'done' AND completed_at IS NOT NULL
       GROUP BY TRIM(TO_CHAR(completed_at, 'Day'))
       ORDER BY cnt DESC
       LIMIT 1`,
      [userId]
    ),
    pool.query(
      `SELECT
         CASE
           WHEN EXTRACT(HOUR FROM completed_at) BETWEEN 5 AND 11 THEN 'Morning (05:00–11:59)'
           WHEN EXTRACT(HOUR FROM completed_at) BETWEEN 12 AND 16 THEN 'Afternoon (12:00–16:59)'
           WHEN EXTRACT(HOUR FROM completed_at) BETWEEN 17 AND 21 THEN 'Evening (17:00–21:59)'
           ELSE 'Night (22:00–04:59)'
         END AS time_window,
         COUNT(*)::int AS cnt
       FROM tasks
       WHERE user_id = $1 AND status = 'done' AND completed_at IS NOT NULL
       GROUP BY time_window
       ORDER BY cnt DESC
       LIMIT 1`,
      [userId]
    ),
    pool.query(
      `SELECT COALESCE(NULLIF(TRIM(category), ''), 'General') AS category,
              COUNT(*) FILTER (WHERE status = 'done')::int AS done_count,
              COUNT(*) FILTER (WHERE status <> 'done')::int AS pending_count
       FROM tasks
       WHERE user_id = $1
       GROUP BY COALESCE(NULLIF(TRIM(category), ''), 'General')
       ORDER BY done_count DESC, pending_count DESC
       LIMIT 6`,
      [userId]
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS sample_count,
         ROUND(AVG(EXTRACT(EPOCH FROM (completed_at - created_at)) / 60.0)::numeric, 0) AS avg_actual_min,
         ROUND(AVG(estimated_minutes)::numeric, 0) AS avg_est_min
       FROM tasks
       WHERE user_id = $1
         AND status = 'done'
         AND completed_at IS NOT NULL
         AND estimated_minutes IS NOT NULL
         AND estimated_minutes > 0`,
      [userId]
    )
  ]);

  const completedCount = countsRes.rows[0]?.completed_count || 0;
  const completed7d = countsRes.rows[0]?.completed_7d || 0;
  const weeklyVelocity = Number((completed7d / 7).toFixed(2));
  const peakDay = dayRes.rows[0]?.day_name || null;
  const peakTimeWindow = windowRes.rows[0]?.time_window || null;
  const categories = catRes.rows;
  const topCategory = categories.find((c) => c.done_count > 0)?.category || null;

  const calibRow = calibRes.rows[0];
  const calibrationSamples = calibRow?.sample_count || 0;
  const avgActualMin = calibRow?.avg_actual_min ? Number(calibRow.avg_actual_min) : null;
  const avgEstMin = calibRow?.avg_est_min ? Number(calibRow.avg_est_min) : null;
  const estimationRatio =
    calibrationSamples >= 3 && avgActualMin && avgEstMin
      ? Number((avgActualMin / avgEstMin).toFixed(2))
      : null;

  const profile = {
    completedCount,
    completed7d,
    weeklyVelocity,
    peakDay,
    peakTimeWindow,
    topCategory,
    calibrationSamples,
    estimationRatio,
    categories
  };

  let twinInsight;
  let source = 'fallback';

  if (completedCount > 0) {
    try {
      const aiRes = await generateCompletion({
        systemPrompt:
          'You are WorkSphere AI Productivity Twin. Summarize the user behavioral profile in 2 concise, personalized sentences based ONLY on the provided metrics.',
        userPrompt: JSON.stringify(profile),
        temperature: 0.3,
        maxTokens: 200
      });
      twinInsight = aiRes.text;
      source = 'ai';
      await logAiUsage(userId, '/api/ai/productivity-twin', aiRes);
    } catch {
      twinInsight = buildTwinSummaryFallback(profile);
    }
  } else {
    twinInsight = buildTwinSummaryFallback(profile);
  }

  const payload = {
    profile,
    twinInsight,
    source,
    explainability: {
      method: 'Behavioral SQL profiling + LLM summary',
      dataSources: ['tasks'],
      factors: ['peakDay', 'peakTimeWindow', 'weeklyVelocity', 'estimationRatio'],
      confidence: completedCount >= 5 ? 'high' : 'low'
    }
  };

  setCached(cacheKey, payload, 60 * 1000);
  return payload;
}

module.exports = {
  buildTwinSummaryFallback,
  getProductivityTwin
};
