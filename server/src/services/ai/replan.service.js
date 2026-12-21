const pool = require('../../config/database');
const { generateCompletion } = require('./ai-provider.service');
const { formatMemoriesForPrompt } = require('./memory.service');
const { logAiUsage } = require('./task-generation.service');

const addDaysIso = (baseDate, days) => {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * Deterministically reschedules overdue tasks into open upcoming slots
 * while respecting capacity per day and dependency order.
 */
function buildDeterministicReplan(
  overdueTasks,
  allPendingTasks,
  dependencyPairs = [],
  { baseDate = new Date(), maxTasksPerDay = 3 } = {}
) {
  if (!overdueTasks || overdueTasks.length === 0) {
    return [];
  }

  const today = new Date(baseDate);
  today.setHours(0, 0, 0, 0);
  const todayIso = today.toISOString().slice(0, 10);

  // Count existing non-overdue scheduled tasks per date
  const dayLoad = new Map();
  for (const t of allPendingTasks) {
    if (!t.due_date) continue;
    const iso = String(t.due_date).slice(0, 10);
    if (iso >= todayIso) {
      dayLoad.set(iso, (dayLoad.get(iso) || 0) + 1);
    }
  }

  // Sort overdue tasks: highest priority first, then earliest original due_date
  const prioWeight = { high: 3, medium: 2, low: 1 };
  const sorted = [...overdueTasks].sort((a, b) => {
    const pw = (prioWeight[b.priority] || 2) - (prioWeight[a.priority] || 2);
    if (pw !== 0) return pw;
    return String(a.due_date).localeCompare(String(b.due_date));
  });

  // Ensure prerequisite due dates are respected
  const depMap = new Map();
  for (const { task_id: taskId, depends_on_task_id: depId } of dependencyPairs) {
    if (!depMap.has(taskId)) depMap.set(taskId, []);
    depMap.get(taskId).push(depId);
  }

  const assignedDates = new Map();
  const proposals = [];

  for (const task of sorted) {
    let minDayOffset = 0;
    const prereqs = depMap.get(task.id) || [];
    for (const depId of prereqs) {
      const depAssigned = assignedDates.get(depId);
      if (depAssigned) {
        const diff = Math.round(
          (new Date(`${depAssigned}T00:00:00`).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (diff > minDayOffset) minDayOffset = diff;
      }
    }

    let chosenIso = addDaysIso(today, minDayOffset);
    for (let offset = minDayOffset; offset <= 30; offset++) {
      const candidate = addDaysIso(today, offset);
      if ((dayLoad.get(candidate) || 0) < maxTasksPerDay) {
        chosenIso = candidate;
        break;
      }
    }

    dayLoad.set(chosenIso, (dayLoad.get(chosenIso) || 0) + 1);
    assignedDates.set(task.id, chosenIso);

    proposals.push({
      taskId: task.id,
      title: task.title,
      priority: task.priority,
      oldDueDate: String(task.due_date).slice(0, 10),
      newDueDate: chosenIso,
      reason: `Shifted from ${String(task.due_date).slice(0, 10)} to open slot on ${chosenIso} (${task.priority} priority).`
    });
  }

  return proposals;
}

async function proposeAutoReplan(userId) {
  const [pendingRes, depsRes] = await Promise.all([
    pool.query(
      `SELECT id, title, status, priority, due_date, estimated_minutes
       FROM tasks
       WHERE user_id = $1 AND status <> 'done'`,
      [userId]
    ),
    pool.query(
      'SELECT task_id, depends_on_task_id FROM task_dependencies WHERE user_id = $1',
      [userId]
    )
  ]);

  const allPending = pendingRes.rows;
  const todayIso = new Date().toISOString().slice(0, 10);
  const overdue = allPending.filter(
    (t) => t.due_date && String(t.due_date).slice(0, 10) < todayIso
  );

  if (overdue.length === 0) {
    return {
      proposals: [],
      summary: 'No overdue tasks found—your current schedule is already on track!'
    };
  }

  const proposals = buildDeterministicReplan(overdue, allPending, depsRes.rows);
  let summary = `Found ${proposals.length} overdue task(s) and rebalanced them into open upcoming slots.`;

  try {
    const memoryText = await formatMemoriesForPrompt(userId);
    const aiRes = await generateCompletion({
      systemPrompt:
        'You are WorkSphere AI Auto-Replanner. Summarize this proposed replan in 2 concise, encouraging sentences.',
      userPrompt: `Replan proposals:\n${JSON.stringify(proposals.slice(0, 10))}${memoryText ? `\nUser Preferences:\n${memoryText}` : ''}`,
      temperature: 0.3,
      maxTokens: 160
    });
    summary = aiRes.text;
    await logAiUsage(userId, '/api/ai/auto-replan', aiRes);
  } catch {
    // Keep deterministic summary
  }

  return {
    proposals,
    summary
  };
}

async function applyAutoReplan(userId, updates) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updatedTasks = [];

    for (const item of updates) {
      const res = await client.query(
        `UPDATE tasks
         SET due_date = $1, start_date = COALESCE(start_date, $1)
         WHERE id = $2 AND user_id = $3
         RETURNING *`,
        [item.newDueDate, item.taskId, userId]
      );
      if (res.rows.length > 0) {
        updatedTasks.push(res.rows[0]);
      }
    }

    await client.query('COMMIT');
    return { updatedTasks };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  buildDeterministicReplan,
  proposeAutoReplan,
  applyAutoReplan
};
