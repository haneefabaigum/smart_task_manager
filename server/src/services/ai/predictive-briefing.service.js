const { getProductivityTwin } = require('./twin.service');
const { analyzeDeadlineRisks } = require('./risk-prediction.service');

/**
 * Stage 2: Unified Predictive Intelligence Briefing
 * Combines Twin velocity + Deadline Risk Radar into an actionable daily forecast.
 */
async function getPredictiveBriefing(userId) {
  const [twin, riskReport] = await Promise.all([
    getProductivityTwin(userId),
    analyzeDeadlineRisks(userId)
  ]);

  const pendingCount = riskReport.risks.length;
  const velocity = twin.profile.weeklyVelocity;
  const estimatedDaysToClear =
    pendingCount === 0 ? 0 : velocity > 0 ? Math.ceil(pendingCount / velocity) : null;

  const topRisk = riskReport.risks[0] || null;
  const alerts = [];

  if (riskReport.summary.high > 0) {
    alerts.push(`${riskReport.summary.high} high-risk task(s) need immediate attention.`);
  }
  if (estimatedDaysToClear !== null && pendingCount > 0) {
    alerts.push(`At your current pace (${velocity}/day), clearing ${pendingCount} pending task(s) will take ~${estimatedDaysToClear} day(s).`);
  } else if (pendingCount > 0) {
    alerts.push(`You have ${pendingCount} pending task(s). Complete a few tasks to calibrate your velocity forecast.`);
  } else {
    alerts.push('All caught up—no pending tasks or deadline risks!');
  }

  return {
    pendingCount,
    weeklyVelocity: velocity,
    estimatedDaysToClear,
    riskSummary: riskReport.summary,
    topRisk,
    peakWindow: twin.profile.peakTimeWindow,
    forecastMessage: alerts.join(' ')
  };
}

module.exports = {
  getPredictiveBriefing
};
