const { z } = require('zod');
const pool = require('../../config/database');
const { generateCompletion } = require('./ai-provider.service');
const { calculateTaskPriority } = require('./prioritization.service');
const { scheduleBlockSchema } = require('../../validators/ai.validator');
const { logAiUsage } = require('./task-generation.service');
const { formatMemoriesForPrompt } = require('./memory.service');

const aiScheduleOutputSchema = z.object({
  blocks: z.array(scheduleBlockSchema).min(1)
});

function toMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

function fromMinutes(totalMins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMins));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Validates that schedule blocks have valid times, no overlaps, fit within available window,
 * and respect task dependencies.
 */
function validateScheduleBlocks(blocks, { startMinutes = 0, endMinutes = 1440, dependencyPairs = [] } = {}) {
  const normalized = blocks
    .map((b) => ({
      ...b,
      startMin: toMinutes(b.startTime),
      endMin: toMinutes(b.endTime)
    }))
    .sort((a, b) => a.startMin - b.startMin);

  for (let i = 0; i < normalized.length; i++) {
    const curr = normalized[i];
    if (curr.endMin <= curr.startMin) {
      return { valid: false, reason: `Block "${curr.title}" has endTime before startTime.` };
    }
    if (curr.startMin < startMinutes || curr.endMin > endMinutes) {
      return { valid: false, reason: `Block "${curr.title}" exceeds available working hours.` };
    }
    if (i > 0 && curr.startMin < normalized[i - 1].endMin) {
      return {
        valid: false,
        reason: `Overlap detected between "${normalized[i - 1].title}" and "${curr.title}".`
      };
    }
  }

  // Dependency order check: prerequisite must finish before dependent starts
  const taskStartMap = new Map();
  const taskEndMap = new Map();
  for (const b of normalized) {
    if (b.type === 'task' && b.taskId) {
      taskStartMap.set(b.taskId, b.startMin);
      taskEndMap.set(b.taskId, b.endMin);
    }
  }

  for (const { task_id: taskId, depends_on_task_id: depId } of dependencyPairs) {
    if (taskStartMap.has(taskId) && taskEndMap.has(depId)) {
      if (taskEndMap.get(depId) > taskStartMap.get(taskId)) {
        return { valid: false, reason: 'Schedule violates task dependency order.' };
      }
    }
  }

  return { valid: true };
}

/**
 * Deterministic fallback/baseline scheduler respecting priority, deadlines, breaks, and dependencies.
 */
function buildDeterministicSchedule(tasks, dependencyPairs, { startMinutes, endMinutes }) {
  const pendingIds = new Set(tasks.map((t) => t.id));
  const prereqMap = new Map();
  for (const { task_id: taskId, depends_on_task_id: depId } of dependencyPairs) {
    if (pendingIds.has(taskId) && pendingIds.has(depId)) {
      if (!prereqMap.has(taskId)) prereqMap.set(taskId, new Set());
      prereqMap.get(taskId).add(depId);
    }
  }

  const scored = tasks.map((t) => {
    const computed = t.priority_score ?? calculateTaskPriority(t, 0).score;
    return { ...t, effectiveScore: computed };
  });

  const scheduledIds = new Set();
  const remaining = [...scored];
  const blocks = [];
  let cursor = startMinutes;
  const breakMinutes = 10;

  while (remaining.length > 0 && cursor + 15 <= endMinutes) {
    // Pick highest-scoring task whose pending prerequisites are already scheduled
    const ready = remaining
      .filter((t) => {
        const deps = prereqMap.get(t.id);
        if (!deps) return true;
        for (const depId of deps) {
          if (!scheduledIds.has(depId)) return false;
        }
        return true;
      })
      .sort((a, b) => b.effectiveScore - a.effectiveScore);

    const chosen = ready[0] || remaining.sort((a, b) => b.effectiveScore - a.effectiveScore)[0];
    const idx = remaining.findIndex((t) => t.id === chosen.id);
    remaining.splice(idx, 1);

    const desiredDuration = Math.min(Math.max(chosen.estimated_minutes || 60, 15), 120);
    const availableLeft = endMinutes - cursor;
    const duration = Math.min(desiredDuration, availableLeft);
    if (duration < 15) break;

    blocks.push({
      taskId: chosen.id,
      title: chosen.title,
      type: 'task',
      startTime: fromMinutes(cursor),
      endTime: fromMinutes(cursor + duration),
      durationMinutes: duration,
      reason: `Priority score ${chosen.effectiveScore}/100`
    });
    scheduledIds.add(chosen.id);
    cursor += duration;

    // Add a short break if there is still meaningful time and tasks left
    if (remaining.length > 0 && cursor + breakMinutes + 20 <= endMinutes) {
      blocks.push({
        taskId: null,
        title: 'Short Break',
        type: 'break',
        startTime: fromMinutes(cursor),
        endTime: fromMinutes(cursor + breakMinutes),
        durationMinutes: breakMinutes,
        reason: 'Rest and recharge between focus blocks'
      });
      cursor += breakMinutes;
    }
  }

  return blocks;
}

async function generateSmartSchedule(userId, { scheduleDate, availableHours, startTime, instruction }) {
  const tasksRes = await pool.query(
    `SELECT * FROM tasks
     WHERE user_id = $1 AND status <> 'done'
     ORDER BY COALESCE(priority_score, 0) DESC, due_date ASC NULLS LAST, created_at DESC`,
    [userId]
  );
  const pendingTasks = tasksRes.rows;

  if (pendingTasks.length === 0) {
    return {
      scheduleDate,
      availableHours,
      startTime,
      blocks: [],
      source: 'empty',
      message: 'No pending tasks to schedule.'
    };
  }

  const depsRes = await pool.query(
    'SELECT task_id, depends_on_task_id FROM task_dependencies WHERE user_id = $1',
    [userId]
  );
  const dependencyPairs = depsRes.rows;

  const startMinutes = toMinutes(startTime);
  const endMinutes = Math.min(23 * 60 + 59, startMinutes + Math.round(availableHours * 60));

  const existingRes = await pool.query(
    'SELECT blocks FROM daily_schedules WHERE user_id = $1 AND schedule_date = $2',
    [userId, scheduleDate]
  );

  // Try AI-assisted ordering/scheduling within exact bounds, then validate deterministically
  let blocks = null;
  let source = 'deterministic';
  const memoryText = await formatMemoriesForPrompt(userId);

  try {
    const taskListText = pendingTasks
      .slice(0, 15)
      .map(
        (t) =>
          `id=${t.id} | title="${t.title}" | priority=${t.priority} | score=${t.priority_score ?? 'unscored'} | estMin=${t.estimated_minutes || 60} | due=${t.due_date ? String(t.due_date).slice(0, 10) : 'none'}`
      )
      .join('\n');

    const aiRes = await generateCompletion({
      systemPrompt: `You are WorkSphere AI, a precise daily scheduler.
Schedule the user's pending tasks strictly between ${fromMinutes(startMinutes)} and ${fromMinutes(endMinutes)} on ${scheduleDate}.
Return ONLY valid JSON:
{
  "blocks": [
    {
      "taskId": 123,
      "title": "Task title",
      "type": "task" | "break",
      "startTime": "HH:MM",
      "endTime": "HH:MM",
      "durationMinutes": 60,
      "reason": "Brief reason"
    }
  ]
}
Rules:
- Never schedule outside ${fromMinutes(startMinutes)}..${fromMinutes(endMinutes)}.
- Never overlap blocks.
- Include 10-15 min break blocks between long tasks.
- Use taskId: null for breaks.`,
      userPrompt: `Instruction: ${instruction || 'Optimize my day'}${memoryText ? `\nUser Preferences:\n${memoryText}` : ''}\nPending tasks:\n${taskListText}`,
      expectJson: true,
      schema: aiScheduleOutputSchema,
      temperature: 0.2,
      maxTokens: 1500
    });

    await logAiUsage(userId, '/api/ai/generate-schedule', aiRes);

    const validation = validateScheduleBlocks(aiRes.data.blocks, {
      startMinutes,
      endMinutes,
      dependencyPairs
    });
    if (validation.valid) {
      blocks = aiRes.data.blocks;
      source = 'ai+validated';
    }
  } catch {
    // Graceful fallback to deterministic scheduler below
  }

  if (!blocks) {
    blocks = buildDeterministicSchedule(pendingTasks, dependencyPairs, {
      startMinutes,
      endMinutes
    });
    source = 'deterministic';
  }

  return {
    scheduleDate,
    availableHours,
    startTime,
    blocks,
    source,
    hasExistingSchedule: existingRes.rows.length > 0
  };
}

async function saveSmartSchedule(userId, scheduleDate, blocks) {
  const depsRes = await pool.query(
    'SELECT task_id, depends_on_task_id FROM task_dependencies WHERE user_id = $1',
    [userId]
  );

  const validation = validateScheduleBlocks(blocks, {
    startMinutes: 0,
    endMinutes: 24 * 60,
    dependencyPairs: depsRes.rows
  });
  if (!validation.valid) {
    const err = new Error(validation.reason);
    err.statusCode = 400;
    throw err;
  }

  const totalMinutes = blocks
    .filter((b) => b.type === 'task')
    .reduce((sum, b) => sum + (b.durationMinutes || 0), 0);

  const result = await pool.query(
    `INSERT INTO daily_schedules (user_id, schedule_date, blocks, total_minutes, updated_at)
     VALUES ($1, $2, $3::jsonb, $4, CURRENT_TIMESTAMP)
     ON CONFLICT (user_id, schedule_date)
     DO UPDATE SET blocks = EXCLUDED.blocks, total_minutes = EXCLUDED.total_minutes, updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [userId, scheduleDate, JSON.stringify(blocks), totalMinutes]
  );

  return result.rows[0];
}

async function getSavedSchedule(userId, scheduleDate) {
  const result = await pool.query(
    'SELECT * FROM daily_schedules WHERE user_id = $1 AND schedule_date = $2',
    [userId, scheduleDate]
  );
  return result.rows[0] || null;
}

module.exports = {
  toMinutes,
  fromMinutes,
  validateScheduleBlocks,
  buildDeterministicSchedule,
  generateSmartSchedule,
  saveSmartSchedule,
  getSavedSchedule
};
