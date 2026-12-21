const { generateTaskPlan } = require('./task-generation.service');
const { calculateTaskPriority } = require('./prioritization.service');
const { validateDependencies } = require('./task-breakdown.service');
const { buildDeterministicSchedule, validateScheduleBlocks } = require('./scheduling.service');
const { recordAgentOutcome } = require('../telemetry.service');

/**
 * Orchestrates 4 specialized agents:
 * 1. Planner Agent -> decomposes goal into structured tasks
 * 2. Prioritizer Agent -> scores & ranks tasks deterministically
 * 3. Scheduler Agent -> builds a conflict-free Day 1 focus schedule
 * 4. Critic Agent -> validates DAG & schedule constraints and flags risks
 */
async function runMultiAgentPipeline(userId, { goal, dailyHours = 4 }) {
  const trace = [];

  // 1. Planner Agent
  const plan = await generateTaskPlan(userId, goal);
  trace.push({
    agent: 'Planner Agent',
    status: 'completed',
    detail: `Generated "${plan.mainTask.title}" with ${plan.subtasks.length} subtask(s).`
  });

  // 2. Prioritizer Agent
  const scoredSubtasks = plan.subtasks.map((sub, idx) => {
    const blockingCount = plan.subtasks.filter((other) =>
      (other.dependsOnIndices || []).includes(idx)
    ).length;

    const prio = calculateTaskPriority(
      {
        title: sub.title,
        priority: sub.priority,
        status: 'todo',
        due_date: sub.suggestedDueDate || null,
        estimated_minutes: sub.estimatedMinutes
      },
      blockingCount
    );

    return {
      ...sub,
      priorityScore: prio.score,
      priorityClassification: prio.classification,
      priorityReason: prio.reason
    };
  });

  trace.push({
    agent: 'Prioritizer Agent',
    status: 'completed',
    detail: `Scored ${scoredSubtasks.length} subtask(s) (top score: ${Math.max(...scoredSubtasks.map((s) => s.priorityScore))}/100).`
  });

  // 3. Scheduler Agent (Day 1 preview starting at 09:00)
  const startMinutes = 9 * 60;
  const endMinutes = Math.min(23 * 60, startMinutes + Math.round(dailyHours * 60));
  const syntheticTasks = scoredSubtasks.map((s, idx) => ({
    id: idx + 1,
    title: s.title,
    priority: s.priority,
    status: 'todo',
    priority_score: s.priorityScore,
    estimated_minutes: s.estimatedMinutes
  }));
  const depPairs = [];
  scoredSubtasks.forEach((s, idx) => {
    (s.dependsOnIndices || []).forEach((depIdx) => {
      depPairs.push({ task_id: idx + 1, depends_on_task_id: depIdx + 1 });
    });
  });

  const dayOneSchedule = buildDeterministicSchedule(syntheticTasks, depPairs, {
    startMinutes,
    endMinutes
  });

  trace.push({
    agent: 'Scheduler Agent',
    status: 'completed',
    detail: `Built ${dayOneSchedule.length}-block Day 1 schedule within ${dailyHours}h window.`
  });

  // 4. Critic Agent
  const dagCheck = validateDependencies(scoredSubtasks);
  const schedCheck = validateScheduleBlocks(dayOneSchedule, {
    startMinutes,
    endMinutes,
    dependencyPairs: depPairs
  });

  const totalEstMinutes = scoredSubtasks.reduce((sum, s) => sum + (s.estimatedMinutes || 60), 0);
  const criticWarnings = [];
  if (!dagCheck.valid) criticWarnings.push(dagCheck.reason);
  if (!schedCheck.valid) criticWarnings.push(schedCheck.reason);
  if (totalEstMinutes > dailyHours * 60 * 14) {
    criticWarnings.push(
      `Total estimated effort (${Math.round(totalEstMinutes / 60)}h) is high for ${dailyHours}h/day—consider splitting milestones.`
    );
  }

  const criticReview = {
    approved: dagCheck.valid && schedCheck.valid,
    totalEstimatedHours: Number((totalEstMinutes / 60).toFixed(1)),
    warnings: criticWarnings,
    summary:
      criticWarnings.length === 0
        ? 'Critic Agent verified: dependency graph is acyclic and Day 1 schedule has zero conflicts.'
        : `Critic Agent flagged ${criticWarnings.length} note(s) for your review.`
  };

  trace.push({
    agent: 'Critic Agent',
    status: criticReview.approved ? 'approved' : 'flagged',
    detail: criticReview.summary
  });

  recordAgentOutcome({
    success: true,
    schemaValid: true,
    scheduleValid: schedCheck.valid
  });

  return {
    pipelineTrace: trace,
    mainTask: plan.mainTask,
    subtasks: scoredSubtasks,
    studyStyle: plan.studyStyle || '',
    recommendedFiles: plan.recommendedFiles || [],
    duplicateTitlesSkipped: plan.duplicateTitlesSkipped,
    dayOneSchedule,
    criticReview
  };
}

module.exports = {
  runMultiAgentPipeline
};
