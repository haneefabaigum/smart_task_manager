const pool = require('../config/database');

const apiLatenciesMs = [];
const MAX_SAMPLES = 200;

const agentStats = {
  success: 0,
  failure: 0,
  schemaValid: 0,
  schemaInvalid: 0,
  scheduleValid: 0,
  scheduleInvalid: 0
};

function recordApiLatency(ms) {
  if (typeof ms !== 'number' || Number.isNaN(ms)) return;
  apiLatenciesMs.push(ms);
  if (apiLatenciesMs.length > MAX_SAMPLES) {
    apiLatenciesMs.shift();
  }
}

function recordAgentOutcome({ success = true, schemaValid = null, scheduleValid = null } = {}) {
  if (success) agentStats.success += 1;
  else agentStats.failure += 1;

  if (schemaValid === true) agentStats.schemaValid += 1;
  if (schemaValid === false) agentStats.schemaInvalid += 1;
  if (scheduleValid === true) agentStats.scheduleValid += 1;
  if (scheduleValid === false) agentStats.scheduleInvalid += 1;
}

async function getEvaluationMetrics() {
  const t0 = Date.now();
  await pool.query('SELECT 1');
  const dbLatencyMs = Date.now() - t0;

  const [aiUsageRes, feedbackRes, predictionRes] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS total_calls,
              COALESCE(AVG(total_tokens), 0)::int AS avg_tokens_per_call,
              COALESCE(SUM(total_tokens), 0)::int AS total_tokens
       FROM ai_usage_logs`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE rating = 'helpful')::int AS helpful
       FROM ai_feedback`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS sample_count,
              ROUND(AVG(ABS(EXTRACT(EPOCH FROM (completed_at - created_at)) / 60.0 - estimated_minutes))::numeric, 1) AS avg_error_min
       FROM tasks
       WHERE status = 'done' AND completed_at IS NOT NULL AND estimated_minutes IS NOT NULL AND estimated_minutes > 0`
    )
  ]);

  const sortedLat = [...apiLatenciesMs].sort((a, b) => a - b);
  const avgApiMs =
    sortedLat.length > 0 ? Math.round(sortedLat.reduce((s, v) => s + v, 0) / sortedLat.length) : 0;
  const p95ApiMs =
    sortedLat.length > 0 ? sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))] : 0;

  const totalAgentRuns = agentStats.success + agentStats.failure;
  const agentReliabilityPct =
    totalAgentRuns > 0 ? Math.round((agentStats.success / totalAgentRuns) * 100) : 100;

  const totalSchemaChecks = agentStats.schemaValid + agentStats.schemaInvalid;
  const aiAccuracyPct =
    totalSchemaChecks > 0 ? Math.round((agentStats.schemaValid / totalSchemaChecks) * 100) : 100;

  const totalSchedChecks = agentStats.scheduleValid + agentStats.scheduleInvalid;
  const planningQualityPct =
    totalSchedChecks > 0 ? Math.round((agentStats.scheduleValid / totalSchedChecks) * 100) : 100;

  const fbTotal = feedbackRes.rows[0]?.total || 0;
  const fbHelpful = feedbackRes.rows[0]?.helpful || 0;
  const userSatisfactionPct = fbTotal > 0 ? Math.round((fbHelpful / fbTotal) * 100) : null;

  const avgTokens = aiUsageRes.rows[0]?.avg_tokens_per_call || 0;
  // Approximate free/low-cost flash token rate ($0.10 / 1M tokens)
  const estimatedCostPerWorkflowUsd = Number(((avgTokens / 1_000_000) * 0.1).toFixed(6));

  return {
    metrics: [
      {
        metric: 'AI Accuracy',
        value: `${aiAccuracyPct}%`,
        detail: `${agentStats.schemaValid} valid / ${totalSchemaChecks} Zod-checked plans`
      },
      {
        metric: 'Planning Quality',
        value: `${planningQualityPct}%`,
        detail: `${agentStats.scheduleValid} constraint-valid schedules`
      },
      {
        metric: 'Prediction Quality',
        value: predictionRes.rows[0]?.avg_error_min ? `±${predictionRes.rows[0].avg_error_min} min` : 'Calibrating',
        detail: `Across ${predictionRes.rows[0]?.sample_count || 0} completed estimated tasks`
      },
      {
        metric: 'Agent Reliability',
        value: `${agentReliabilityPct}%`,
        detail: `${agentStats.success} succeeded / ${agentStats.failure} failed`
      },
      {
        metric: 'API Performance',
        value: `${avgApiMs}ms avg`,
        detail: `p95: ${p95ApiMs}ms (${sortedLat.length} sampled requests)`
      },
      {
        metric: 'Database Performance',
        value: `${dbLatencyMs}ms`,
        detail: 'PostgreSQL round-trip query latency'
      },
      {
        metric: 'AI Cost',
        value: `$${estimatedCostPerWorkflowUsd}`,
        detail: `${avgTokens} avg tokens/workflow (${aiUsageRes.rows[0]?.total_calls || 0} calls)`
      },
      {
        metric: 'User Satisfaction',
        value: userSatisfactionPct !== null ? `${userSatisfactionPct}%` : 'No ratings yet',
        detail: `${fbHelpful}/${fbTotal} helpful ratings`
      }
    ]
  };
}

module.exports = {
  recordApiLatency,
  recordAgentOutcome,
  getEvaluationMetrics
};
