const pool = require('../../config/database');
const { getProductivityTwin } = require('./twin.service');
const { analyzeDeadlineRisks } = require('./risk-prediction.service');

/**
 * 2. AI Goal Achievement Simulator ("What-If" Engine)
 */
async function simulateGoalAchievement(userId, { dailyHours = 3, targetDays = 14, includeBacklog = true } = {}) {
  const [tasksRes, twin] = await Promise.all([
    pool.query(
      `SELECT id, title, status, priority, estimated_minutes, due_date
       FROM tasks
       WHERE user_id = $1 AND status <> 'done'`,
      [userId]
    ),
    getProductivityTwin(userId)
  ]);

  const pendingTasks = tasksRes.rows;
  const totalEstimatedMinutes = includeBacklog
    ? pendingTasks.reduce((sum, t) => sum + (t.estimated_minutes || 60), 0)
    : 0;

  const calibration = twin.profile.estimationRatio || 1.0;
  const calibratedHours = Number(((totalEstimatedMinutes / 60) * calibration).toFixed(1));
  const totalCapacityHours = Number((dailyHours * targetDays).toFixed(1));
  const utilizationPct =
    totalCapacityHours > 0 ? Math.round((calibratedHours / totalCapacityHours) * 100) : 100;

  const requiredHoursPerDay =
    targetDays > 0 ? Number((calibratedHours / targetDays).toFixed(1)) : calibratedHours;

  let successProbability;
  let stressLevel;
  if (calibratedHours === 0) {
    successProbability = 99;
    stressLevel = 'Low';
  } else if (utilizationPct <= 70) {
    successProbability = 90;
    stressLevel = 'Low';
  } else if (utilizationPct <= 100) {
    successProbability = 72;
    stressLevel = 'Moderate';
  } else if (utilizationPct <= 135) {
    successProbability = 48;
    stressLevel = 'High';
  } else {
    successProbability = 25;
    stressLevel = 'Overloaded';
  }

  const projectedDaysNeeded =
    dailyHours > 0 ? Math.ceil(calibratedHours / dailyHours) : null;
  const projectedFinishDate =
    projectedDaysNeeded !== null
      ? new Date(Date.now() + projectedDaysNeeded * 86400000).toISOString().slice(0, 10)
      : null;

  return {
    inputs: { dailyHours, targetDays, includeBacklog },
    pendingTaskCount: pendingTasks.length,
    calibrationFactor: calibration,
    calibratedHoursNeeded: calibratedHours,
    totalCapacityHours,
    utilizationPct,
    requiredHoursPerDay,
    projectedDaysNeeded,
    projectedFinishDate,
    successProbability,
    stressLevel,
    recommendation:
      utilizationPct > 100
        ? `Capacity deficit: you need ~${requiredHoursPerDay}h/day (or ${projectedDaysNeeded} days at ${dailyHours}h/day) to finish all ${pendingTasks.length} pending tasks.`
        : `Achievable plan: ${utilizationPct}% capacity utilization at ${dailyHours}h/day.`
  };
}

/**
 * 1. AI Digital Chief of Staff + 3. Digital Project Twin
 */
async function getChiefOfStaffBriefing(userId) {
  const [twin, risks, parentsRes] = await Promise.all([
    getProductivityTwin(userId),
    analyzeDeadlineRisks(userId),
    pool.query(
      `SELECT p.id, p.title, p.status, p.priority, p.due_date,
              COUNT(c.id)::int AS subtask_total,
              COUNT(c.id) FILTER (WHERE c.status = 'done')::int AS subtask_done,
              COALESCE(SUM(c.estimated_minutes) FILTER (WHERE c.status <> 'done'), 0)::int AS remaining_minutes
       FROM tasks p
       LEFT JOIN tasks c ON c.parent_task_id = p.id
       WHERE p.user_id = $1 AND p.parent_task_id IS NULL
       GROUP BY p.id, p.title, p.status, p.priority, p.due_date
       ORDER BY p.created_at DESC
       LIMIT 6`,
      [userId]
    )
  ]);

  const projectTwins = parentsRes.rows.map((p) => {
    const progressPct =
      p.subtask_total > 0
        ? Math.round((p.subtask_done / p.subtask_total) * 100)
        : p.status === 'done'
        ? 100
        : 0;
    return {
      id: p.id,
      title: p.title,
      status: p.status,
      progressPct,
      subtaskTotal: p.subtask_total,
      subtaskDone: p.subtask_done,
      remainingHours: Number((p.remaining_minutes / 60).toFixed(1)),
      dueDate: p.due_date ? String(p.due_date).slice(0, 10) : null
    };
  });

  const topDecisions = [];
  if (risks.summary.high > 0 && risks.risks[0]) {
    topDecisions.push(`Unblock or complete "${risks.risks[0].title}" (${risks.risks[0].riskLevel} deadline risk).`);
  }
  if (twin.profile.peakTimeWindow) {
    topDecisions.push(`Schedule deep-focus work during your peak window: ${twin.profile.peakTimeWindow}.`);
  }
  if (projectTwins.length > 0) {
    const activeProj = projectTwins.find((p) => p.progressPct < 100);
    if (activeProj) {
      topDecisions.push(`Advance project "${activeProj.title}" (${activeProj.progressPct}% complete, ${activeProj.remainingHours}h left).`);
    }
  }
  if (topDecisions.length === 0) {
    topDecisions.push('All caught up! Add a new goal in the AI Plan Generator to start a new sprint.');
  }

  return {
    executiveSummary: `Chief of Staff Briefing: ${risks.risks.length} active pending task(s), ${risks.summary.high} high-risk, 7-day pace ${twin.profile.weeklyVelocity} tasks/day.`,
    topDecisions,
    projectTwins,
    riskSummary: risks.summary
  };
}

module.exports = {
  simulateGoalAchievement,
  getChiefOfStaffBriefing
};
