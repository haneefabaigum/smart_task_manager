const pool = require('../../config/database');
const { generateCompletion } = require('./ai-provider.service');
const { logAiUsage } = require('./task-generation.service');
const { getCached, setCached } = require('./ai-cache.service');

function buildFallbackRecommendation(metrics) {
  if (metrics.totalTasks === 0) {
    return 'You have no tasks yet. Create your first goal in the AI Plan Generator to start tracking productivity insights.';
  }
  const parts = [];
  if (metrics.overdueTasks > 0) {
    parts.push(`You have ${metrics.overdueTasks} overdue task(s)—prioritize clearing those first.`);
  }
  if (metrics.completionPercentage < 50 && metrics.pendingTasks > 3) {
    parts.push('Your completion rate is below 50%; consider scheduling fewer tasks simultaneously and using Smart Schedule.');
  } else if (metrics.completionPercentage >= 70) {
    parts.push(`Strong momentum at ${metrics.completionPercentage}% completion!`);
  }
  if (metrics.delayedCategories.length > 0) {
    parts.push(`Most delayed category: ${metrics.delayedCategories[0].category} (${metrics.delayedCategories[0].overdueCount} overdue).`);
  }
  return parts.join(' ') || 'Keep maintaining steady daily progress across your pending tasks.';
}

async function getProductivityInsights(userId) {
  const cacheKey = `user:${userId}:insights`;
  const cached = getCached(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const summaryRes = await pool.query(
    `SELECT
       COUNT(*)::int AS total_tasks,
       COUNT(*) FILTER (WHERE status = 'done')::int AS completed_tasks,
       COUNT(*) FILTER (WHERE status <> 'done')::int AS pending_tasks,
       COUNT(*) FILTER (WHERE status <> 'done' AND due_date IS NOT NULL AND due_date < CURRENT_DATE)::int AS overdue_tasks,
       ROUND(
         COALESCE(
           AVG(EXTRACT(EPOCH FROM (completed_at - created_at)) / 3600.0)
             FILTER (WHERE status = 'done' AND completed_at IS NOT NULL),
           0
         )::numeric,
         1
       ) AS avg_completion_hours
     FROM tasks
     WHERE user_id = $1`,
    [userId]
  );

  const row = summaryRes.rows[0];
  const totalTasks = row.total_tasks || 0;
  const completedTasks = row.completed_tasks || 0;
  const pendingTasks = row.pending_tasks || 0;
  const overdueTasks = row.overdue_tasks || 0;
  const completionPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const avgCompletionHours = Number(row.avg_completion_hours || 0);

  // 7-day completion trend via SQL generate_series
  const trendRes = await pool.query(
    `SELECT
       d::date AS day,
       COUNT(t.id)::int AS completed_count
     FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day') AS d
     LEFT JOIN tasks t
       ON t.user_id = $1
       AND t.status = 'done'
       AND t.completed_at IS NOT NULL
       AND t.completed_at::date = d::date
     GROUP BY d
     ORDER BY d ASC`,
    [userId]
  );

  const weeklyTrend = trendRes.rows.map((r) => ({
    day: String(r.day).slice(0, 10),
    completed: r.completed_count
  }));

  // Frequently delayed categories via SQL
  const delayedRes = await pool.query(
    `SELECT
       COALESCE(NULLIF(TRIM(category), ''), 'General') AS category,
       COUNT(*)::int AS overdue_count
     FROM tasks
     WHERE user_id = $1
       AND status <> 'done'
       AND due_date IS NOT NULL
       AND due_date < CURRENT_DATE
     GROUP BY COALESCE(NULLIF(TRIM(category), ''), 'General')
     ORDER BY overdue_count DESC
     LIMIT 5`,
    [userId]
  );

  const delayedCategories = delayedRes.rows.map((r) => ({
    category: r.category,
    overdueCount: r.overdue_count
  }));

  // Status breakdown for chart
  const statusRes = await pool.query(
    `SELECT status, COUNT(*)::int AS count
     FROM tasks
     WHERE user_id = $1
     GROUP BY status`,
    [userId]
  );

  // Advanced Analytics: category efficiency + priority distribution + estimated focus hours
  const [categoryStatsRes, priorityDistRes, focusHoursRes] = await Promise.all([
    pool.query(
      `SELECT
         COALESCE(NULLIF(TRIM(category), ''), 'General') AS category,
         COUNT(*) FILTER (WHERE status = 'done')::int AS completed,
         COUNT(*) FILTER (WHERE status <> 'done')::int AS pending
       FROM tasks
       WHERE user_id = $1
       GROUP BY COALESCE(NULLIF(TRIM(category), ''), 'General')
       ORDER BY (COUNT(*)) DESC
       LIMIT 6`,
      [userId]
    ),
    pool.query(
      `SELECT priority, COUNT(*)::int AS count
       FROM tasks
       WHERE user_id = $1
       GROUP BY priority`,
      [userId]
    ),
    pool.query(
      `SELECT
         ROUND(COALESCE(SUM(estimated_minutes) FILTER (WHERE status = 'done'), 0) / 60.0, 1) AS completed_hours,
         ROUND(COALESCE(SUM(estimated_minutes) FILTER (WHERE status <> 'done'), 0) / 60.0, 1) AS pending_hours
       FROM tasks
       WHERE user_id = $1`,
      [userId]
    )
  ]);

  const metrics = {
    totalTasks,
    completedTasks,
    pendingTasks,
    overdueTasks,
    completionPercentage,
    avgCompletionHours,
    weeklyTrend,
    delayedCategories,
    statusBreakdown: statusRes.rows,
    categoryPerformance: categoryStatsRes.rows,
    priorityDistribution: priorityDistRes.rows,
    focusHours: {
      completed: Number(focusHoursRes.rows[0]?.completed_hours || 0),
      pending: Number(focusHoursRes.rows[0]?.pending_hours || 0)
    }
  };

  let recommendation;
  let source = 'fallback';

  if (totalTasks > 0) {
    try {
      const aiRes = await generateCompletion({
        systemPrompt:
          'You are WorkSphere AI. Interpret these exact SQL productivity metrics in 2-3 concise sentences and give actionable advice. Never invent numbers.',
        userPrompt: JSON.stringify(metrics),
        temperature: 0.3,
        maxTokens: 220
      });
      recommendation = aiRes.text;
      source = 'ai';
      await logAiUsage(userId, '/api/ai/productivity-insights', aiRes);
    } catch {
      recommendation = buildFallbackRecommendation(metrics);
    }
  } else {
    recommendation = buildFallbackRecommendation(metrics);
  }

  const payload = {
    metrics,
    recommendation,
    source,
    explainability: {
      method: 'SQL aggregation + LLM interpretation',
      dataSources: ['tasks'],
      factors: ['completionPercentage', 'overdueTasks', 'weeklyTrend', 'delayedCategories'],
      confidence: totalTasks >= 5 ? 'high' : 'low'
    }
  };

  setCached(cacheKey, payload, 60 * 1000);
  return payload;
}

module.exports = {
  buildFallbackRecommendation,
  getProductivityInsights
};
