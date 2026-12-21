const pool = require('../config/database');
const {
  generateTasksInputSchema,
  saveGeneratedTasksInputSchema,
  breakdownTaskInputSchema,
  saveBreakdownInputSchema,
  generateScheduleInputSchema,
  saveScheduleInputSchema,
  assistantInputSchema,
  memoryInputSchema,
  applyReplanInputSchema,
  multiAgentInputSchema
} = require('../validators/ai.validator');
const {
  generateTaskPlan,
  saveGeneratedTaskPlan
} = require('../services/ai/task-generation.service');
const {
  generateTaskBreakdown,
  saveTaskBreakdown
} = require('../services/ai/task-breakdown.service');
const { prioritizeUserTasks } = require('../services/ai/prioritization.service');
const {
  generateSmartSchedule,
  saveSmartSchedule,
  getSavedSchedule
} = require('../services/ai/scheduling.service');
const {
  askAssistant,
  getConversationHistory
} = require('../services/ai/assistant.service');
const { getProductivityInsights } = require('../services/ai/productivity.service');
const { analyzeDeadlineRisks } = require('../services/ai/risk-prediction.service');
const {
  getUserMemories,
  addUserMemory,
  deleteUserMemory
} = require('../services/ai/memory.service');
const { getProductivityTwin } = require('../services/ai/twin.service');
const {
  proposeAutoReplan,
  applyAutoReplan
} = require('../services/ai/replan.service');
const { runMultiAgentPipeline } = require('../services/ai/multi-agent.service');
const { runAutonomousCycle } = require('../services/ai/autonomous.service');
const { getPredictiveBriefing } = require('../services/ai/predictive-briefing.service');
const { recordFeedback, getFeedbackStats } = require('../services/ai/feedback.service');
const {
  simulateGoalAchievement,
  getChiefOfStaffBriefing
} = require('../services/ai/chief-of-staff.service');
const { AiProviderError } = require('../services/ai/ai-provider.service');

let io;
const setIo = (socketIo) => {
  io = socketIo;
};

const handleControllerError = (res, err, fallbackMessage) => {
  if (err instanceof AiProviderError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code
    });
  }
  if (err?.statusCode) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  console.error('[AI Controller Error]:', err.message);
  return res.status(500).json({ error: fallbackMessage });
};

async function generateTasks(req, res) {
  const parsed = generateTasksInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid goal input'
    });
  }

  try {
    const plan = await generateTaskPlan(req.user.id, parsed.data.goal);
    return res.status(200).json(plan);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to generate AI task plan');
  }
}

async function saveGeneratedTasks(req, res) {
  const parsed = saveGeneratedTasksInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid task plan payload'
    });
  }

  try {
    const saved = await saveGeneratedTaskPlan(req.user.id, parsed.data);

    if (io) {
      const allTasks = await pool.query(
        'SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC',
        [req.user.id]
      );
      io.to(`user:${req.user.id}`).emit('tasks-updated', allTasks.rows);
    }

    return res.status(201).json({
      message: `Saved "${saved.mainTask.title}" with ${saved.subtasks.length} subtask(s).`,
      ...saved
    });
  } catch (err) {
    return handleControllerError(res, err, 'Failed to save generated tasks');
  }
}

async function breakdownTask(req, res) {
  const parsed = breakdownTaskInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Valid taskId is required'
    });
  }

  try {
    const result = await generateTaskBreakdown(req.user.id, parsed.data.taskId);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to break down task');
  }
}

async function saveBreakdown(req, res) {
  const parsed = saveBreakdownInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid breakdown payload'
    });
  }

  try {
    const saved = await saveTaskBreakdown(
      req.user.id,
      parsed.data.parentTaskId,
      parsed.data.subtasks
    );

    if (io) {
      const allTasks = await pool.query(
        'SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC',
        [req.user.id]
      );
      io.to(`user:${req.user.id}`).emit('tasks-updated', allTasks.rows);
    }

    return res.status(201).json({
      message: `Added ${saved.savedSubtasks.length} subtask(s).`,
      ...saved
    });
  } catch (err) {
    return handleControllerError(res, err, 'Failed to save task breakdown');
  }
}

async function prioritizeTasks(req, res) {
  try {
    const result = await prioritizeUserTasks(req.user.id);

    if (io) {
      io.to(`user:${req.user.id}`).emit('tasks-updated', result.tasks);
    }

    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to prioritize tasks');
  }
}

async function generateSchedule(req, res) {
  const parsed = generateScheduleInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid schedule request'
    });
  }

  try {
    const schedule = await generateSmartSchedule(req.user.id, parsed.data);
    return res.status(200).json(schedule);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to generate schedule');
  }
}

async function saveSchedule(req, res) {
  const parsed = saveScheduleInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid schedule payload'
    });
  }

  try {
    const saved = await saveSmartSchedule(
      req.user.id,
      parsed.data.scheduleDate,
      parsed.data.blocks
    );
    return res.status(201).json({
      message: `Schedule saved for ${parsed.data.scheduleDate}!`,
      schedule: saved
    });
  } catch (err) {
    return handleControllerError(res, err, 'Failed to save schedule');
  }
}

async function getSchedule(req, res) {
  const scheduleDate = String(req.query.date || new Date().toISOString().slice(0, 10));
  try {
    const schedule = await getSavedSchedule(req.user.id, scheduleDate);
    return res.status(200).json({ schedule });
  } catch (err) {
    return handleControllerError(res, err, 'Failed to load schedule');
  }
}

async function assistantChat(req, res) {
  const parsed = assistantInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Valid message is required'
    });
  }

  try {
    const result = await askAssistant(req.user.id, parsed.data);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to process assistant request');
  }
}

async function getAssistantHistory(req, res) {
  const conversationId = req.query.conversationId ? Number(req.query.conversationId) : null;
  try {
    const history = await getConversationHistory(req.user.id, conversationId);
    return res.status(200).json(history);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to load assistant history');
  }
}

async function productivityInsights(req, res) {
  try {
    const insights = await getProductivityInsights(req.user.id);
    return res.status(200).json(insights);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to generate productivity insights');
  }
}

async function deadlineRisks(req, res) {
  try {
    const result = await analyzeDeadlineRisks(req.user.id);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to analyze deadline risks');
  }
}

async function listMemories(req, res) {
  try {
    const memories = await getUserMemories(req.user.id);
    return res.status(200).json({ memories });
  } catch (err) {
    return handleControllerError(res, err, 'Failed to load AI memories');
  }
}

async function createMemory(req, res) {
  const parsed = memoryInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid memory input'
    });
  }
  try {
    const memory = await addUserMemory(req.user.id, parsed.data);
    return res.status(201).json({ memory });
  } catch (err) {
    return handleControllerError(res, err, 'Failed to save AI memory');
  }
}

async function removeMemory(req, res) {
  const memoryId = parseInt(req.params.id, 10);
  if (!Number.isInteger(memoryId) || memoryId <= 0) {
    return res.status(400).json({ error: 'Valid memory ID is required' });
  }
  try {
    const result = await deleteUserMemory(req.user.id, memoryId);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to delete AI memory');
  }
}

async function productivityTwin(req, res) {
  try {
    const result = await getProductivityTwin(req.user.id);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to build productivity twin');
  }
}

async function autoReplan(req, res) {
  try {
    const result = await proposeAutoReplan(req.user.id);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to generate auto-replan');
  }
}

async function applyReplan(req, res) {
  const parsed = applyReplanInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid replan payload'
    });
  }

  try {
    const result = await applyAutoReplan(req.user.id, parsed.data.updates);

    if (io) {
      const allTasks = await pool.query(
        'SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC',
        [req.user.id]
      );
      io.to(`user:${req.user.id}`).emit('tasks-updated', allTasks.rows);
    }

    return res.status(200).json({
      message: `Rescheduled ${result.updatedTasks.length} task(s).`,
      ...result
    });
  } catch (err) {
    return handleControllerError(res, err, 'Failed to apply replan');
  }
}

async function multiAgentPlan(req, res) {
  const parsed = multiAgentInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid multi-agent input'
    });
  }

  try {
    const result = await runMultiAgentPipeline(req.user.id, parsed.data);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to run multi-agent pipeline');
  }
}

async function autonomousRun(req, res) {
  const availableHours = Math.min(16, Math.max(0.5, Number(req.body?.availableHours) || 4));
  const startTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(req.body?.startTime || '')
    ? req.body.startTime
    : '09:00';

  try {
    const result = await runAutonomousCycle(req.user.id, { availableHours, startTime });

    if (io) {
      io.to(`user:${req.user.id}`).emit('tasks-updated', result.tasks);
    }

    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to run autonomous AI cycle');
  }
}

async function predictiveBriefing(req, res) {
  try {
    const briefing = await getPredictiveBriefing(req.user.id);
    return res.status(200).json(briefing);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to generate predictive briefing');
  }
}

async function submitFeedback(req, res) {
  const feature = String(req.body?.feature || '').trim();
  const rating = req.body?.rating;
  if (!feature || !['helpful', 'not_helpful'].includes(rating)) {
    return res.status(400).json({ error: 'Valid feature and rating (helpful | not_helpful) are required' });
  }
  try {
    const feedback = await recordFeedback(req.user.id, {
      feature,
      rating,
      comment: req.body?.comment ? String(req.body.comment).slice(0, 400) : null
    });
    return res.status(201).json({ feedback });
  } catch (err) {
    return handleControllerError(res, err, 'Failed to save feedback');
  }
}

async function feedbackStats(req, res) {
  try {
    const stats = await getFeedbackStats(req.user.id);
    return res.status(200).json(stats);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to load feedback stats');
  }
}

async function simulateGoal(req, res) {
  const dailyHours = Math.min(16, Math.max(0.5, Number(req.body?.dailyHours) || 3));
  const targetDays = Math.min(90, Math.max(1, Number(req.body?.targetDays) || 14));
  const includeBacklog = req.body?.includeBacklog !== false;
  try {
    const simulation = await simulateGoalAchievement(req.user.id, {
      dailyHours,
      targetDays,
      includeBacklog
    });
    return res.status(200).json(simulation);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to simulate goal');
  }
}

async function chiefOfStaff(req, res) {
  try {
    const briefing = await getChiefOfStaffBriefing(req.user.id);
    return res.status(200).json(briefing);
  } catch (err) {
    return handleControllerError(res, err, 'Failed to load Chief of Staff briefing');
  }
}

module.exports = {
  setIo,
  generateTasks,
  saveGeneratedTasks,
  breakdownTask,
  saveBreakdown,
  prioritizeTasks,
  generateSchedule,
  saveSchedule,
  getSchedule,
  assistantChat,
  getAssistantHistory,
  productivityInsights,
  deadlineRisks,
  listMemories,
  createMemory,
  removeMemory,
  productivityTwin,
  autoReplan,
  applyReplan,
  multiAgentPlan,
  autonomousRun,
  predictiveBriefing,
  submitFeedback,
  feedbackStats,
  simulateGoal,
  chiefOfStaff
};
