const pool = require('../../config/database');

/**
 * Evaluates deadline risk for a single pending task.
 * Clearly distinguishes heuristic estimates from statistically validated historical patterns.
 */
function evaluateTaskRisk(task, { unfinishedPrereqs = 0, pendingWorkloadCount = 0, historicalSampleCount = 0, historicalAvgHours = null, now = new Date() } = {}) {
  if (task.status === 'done') {
    return {
      riskLevel: 'Low',
      riskScore: 0,
      basis: 'heuristic',
      reason: 'Task is already completed.'
    };
  }

  if (!task.due_date) {
    return {
      riskLevel: 'Low',
      riskScore: 15,
      basis: 'heuristic',
      reason: 'Heuristic estimate: no due date set, so no immediate deadline risk.'
    };
  }

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${String(task.due_date).slice(0, 10)}T00:00:00`);
  const remainingDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  const estHours = (task.estimated_minutes || 60) / 60;
  let riskScore = 0;
  const reasons = [];

  // 1. Remaining time vs estimated effort
  if (remainingDays < 0) {
    riskScore += 60;
    reasons.push(`it is already overdue by ${Math.abs(remainingDays)} day(s)`);
  } else if (remainingDays === 0) {
    riskScore += estHours > 2 ? 55 : 40;
    reasons.push('it is due today');
  } else if (remainingDays === 1) {
    riskScore += estHours > 4 ? 48 : 32;
    reasons.push('only 1 day remains before the deadline');
  } else if (remainingDays <= 3) {
    riskScore += estHours > 6 ? 38 : 22;
    reasons.push(`${remainingDays} days remain`);
  } else {
    riskScore += 8;
  }

  // 2. Progress status
  if (task.status === 'todo' && remainingDays <= 2) {
    riskScore += 15;
    reasons.push('work has not started yet');
  }

  // 3. Unfinished blocking prerequisites
  if (unfinishedPrereqs > 0) {
    riskScore += Math.min(unfinishedPrereqs * 15, 30);
    reasons.push(`it depends on ${unfinishedPrereqs} unfinished task(s)`);
  }

  // 4. Current workload pressure
  if (pendingWorkloadCount >= 10 && remainingDays <= 3) {
    riskScore += 12;
    reasons.push(`current pending workload is high (${pendingWorkloadCount} tasks)`);
  }

  // 5. Historical completion pattern (only when >= 5 completed tasks exist)
  const hasStatisticalHistory = historicalSampleCount >= 5 && historicalAvgHours !== null;
  if (hasStatisticalHistory && remainingDays >= 0) {
    const remainingHoursWindow = Math.max(remainingDays, 0.5) * 4; // assume ~4h/day capacity
    if (historicalAvgHours > remainingHoursWindow) {
      riskScore += 12;
      reasons.push(`your historical avg completion pace (${historicalAvgHours}h) exceeds remaining window`);
    }
  }

  const clamped = Math.max(0, Math.min(100, riskScore));
  const riskLevel = clamped >= 60 ? 'High' : clamped >= 30 ? 'Medium' : 'Low';
  const basis = hasStatisticalHistory ? 'historical+heuristic' : 'heuristic';
  const basisLabel = hasStatisticalHistory
    ? `Heuristic + historical pattern (${historicalSampleCount} completed tasks)`
    : 'Heuristic estimate (insufficient historical completion data for statistical validation)';

  const reason =
    reasons.length > 0
      ? `${basisLabel}: ${riskLevel} risk because ${reasons.join(', ')}.`
      : `${basisLabel}: ${riskLevel} risk with comfortable time remaining.`;

  return {
    riskLevel,
    riskScore: clamped,
    basis,
    reason
  };
}

async function analyzeDeadlineRisks(userId) {
  const pendingRes = await pool.query(
    `SELECT * FROM tasks
     WHERE user_id = $1 AND status <> 'done'
     ORDER BY due_date ASC NULLS LAST, created_at DESC`,
    [userId]
  );
  const pendingTasks = pendingRes.rows;

  const historyRes = await pool.query(
    `SELECT
       COUNT(*)::int AS sample_count,
       ROUND(AVG(EXTRACT(EPOCH FROM (completed_at - created_at)) / 3600.0)::numeric, 1) AS avg_hours
     FROM tasks
     WHERE user_id = $1 AND status = 'done' AND completed_at IS NOT NULL`,
    [userId]
  );
  const historicalSampleCount = historyRes.rows[0]?.sample_count || 0;
  const historicalAvgHours = historyRes.rows[0]?.avg_hours ? Number(historyRes.rows[0].avg_hours) : null;

  const depsRes = await pool.query(
    `SELECT td.task_id, COUNT(*)::int AS unfinished_prereqs
     FROM task_dependencies td
     JOIN tasks prereq ON prereq.id = td.depends_on_task_id
     WHERE td.user_id = $1 AND prereq.status <> 'done'
     GROUP BY td.task_id`,
    [userId]
  );
  const prereqMap = new Map(depsRes.rows.map((r) => [r.task_id, r.unfinished_prereqs]));

  const risks = pendingTasks.map((task) => {
    const assessment = evaluateTaskRisk(task, {
      unfinishedPrereqs: prereqMap.get(task.id) || 0,
      pendingWorkloadCount: pendingTasks.length,
      historicalSampleCount,
      historicalAvgHours
    });
    return {
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.due_date ? String(task.due_date).slice(0, 10) : null,
      estimatedMinutes: task.estimated_minutes,
      ...assessment
    };
  });

  const order = { High: 3, Medium: 2, Low: 1 };
  risks.sort((a, b) => order[b.riskLevel] - order[a.riskLevel] || b.riskScore - a.riskScore);

  return {
    disclaimer:
      'Risk predictions are advisory estimates based on deadlines, dependencies, and workload—not guaranteed outcomes.',
    statisticalBasisAvailable: historicalSampleCount >= 5,
    historicalSampleCount,
    summary: {
      high: risks.filter((r) => r.riskLevel === 'High').length,
      medium: risks.filter((r) => r.riskLevel === 'Medium').length,
      low: risks.filter((r) => r.riskLevel === 'Low').length
    },
    risks
  };
}

module.exports = {
  evaluateTaskRisk,
  analyzeDeadlineRisks
};
