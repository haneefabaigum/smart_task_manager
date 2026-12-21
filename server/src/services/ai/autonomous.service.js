const { prioritizeUserTasks } = require('./prioritization.service');
const { proposeAutoReplan, applyAutoReplan } = require('./replan.service');
const { generateSmartSchedule, saveSmartSchedule } = require('./scheduling.service');

/**
 * Stage 1: Autonomous AI Execution Loop
 * Automatically prioritizes tasks, replans overdue tasks into open slots,
 * and builds + saves today's conflict-free schedule in one atomic workflow.
 */
async function runAutonomousCycle(userId, { availableHours = 4, startTime = '09:00' } = {}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const actions = [];

  // 1. Prioritize all active tasks
  const prioritized = await prioritizeUserTasks(userId);
  const pendingCount = prioritized.tasks.filter((t) => t.status !== 'done').length;
  actions.push({
    step: 'Prioritize',
    detail: `Scored ${prioritized.tasks.length} task(s); ${pendingCount} pending.`
  });

  // 2. Auto-replan any overdue tasks
  let replannedCount = 0;
  const replanProposal = await proposeAutoReplan(userId);
  if (replanProposal.proposals.length > 0) {
    const updates = replanProposal.proposals.map((p) => ({
      taskId: p.taskId,
      newDueDate: p.newDueDate
    }));
    const applied = await applyAutoReplan(userId, updates);
    replannedCount = applied.updatedTasks.length;
    actions.push({
      step: 'Auto-Replan',
      detail: `Rescheduled ${replannedCount} overdue task(s) into open slots.`
    });
  } else {
    actions.push({
      step: 'Auto-Replan',
      detail: 'No overdue tasks found.'
    });
  }

  // 3. Generate & save today's schedule
  let scheduledBlocks = 0;
  const scheduleResult = await generateSmartSchedule(userId, {
    scheduleDate: todayIso,
    availableHours,
    startTime,
    instruction: 'Autonomous daily execution plan'
  });

  if (scheduleResult.blocks.length > 0) {
    await saveSmartSchedule(userId, todayIso, scheduleResult.blocks);
    scheduledBlocks = scheduleResult.blocks.filter((b) => b.type === 'task').length;
    actions.push({
      step: 'Schedule',
      detail: `Saved ${scheduledBlocks} focus block(s) for ${todayIso} (${availableHours}h window).`
    });
  } else {
    actions.push({
      step: 'Schedule',
      detail: 'No pending tasks to schedule today.'
    });
  }

  return {
    scheduleDate: todayIso,
    actions,
    aiSummary: prioritized.aiSummary,
    replannedCount,
    scheduledBlocks,
    tasks: prioritized.tasks,
    schedule: scheduleResult.blocks
  };
}

module.exports = {
  runAutonomousCycle
};
