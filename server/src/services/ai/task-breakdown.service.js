const pool = require('../../config/database');
const { generateCompletion } = require('./ai-provider.service');
const { breakdownPlanSchema } = require('../../validators/ai.validator');
const { logAiUsage } = require('./task-generation.service');

/**
 * Validates that subtask dependencies contain no self-references, out-of-bounds indices, or cycles.
 */
function validateDependencies(subtasks) {
  const n = subtasks.length;
  for (let i = 0; i < n; i++) {
    const deps = subtasks[i].dependsOnIndices || [];
    for (const dep of deps) {
      if (!Number.isInteger(dep) || dep < 0 || dep >= n || dep === i) {
        return { valid: false, reason: `Invalid dependency index ${dep} on subtask ${i + 1}` };
      }
    }
  }

  // DFS cycle detection: 0 = unvisited, 1 = visiting, 2 = visited
  const state = new Array(n).fill(0);
  const hasCycle = (node) => {
    state[node] = 1;
    for (const dep of subtasks[node].dependsOnIndices || []) {
      if (state[dep] === 1) return true;
      if (state[dep] === 0 && hasCycle(dep)) return true;
    }
    state[node] = 2;
    return false;
  };

  for (let i = 0; i < n; i++) {
    if (state[i] === 0 && hasCycle(i)) {
      return { valid: false, reason: 'Circular dependency detected between subtasks' };
    }
  }

  return { valid: true };
}

async function generateTaskBreakdown(userId, taskId) {
  const taskResult = await pool.query(
    'SELECT * FROM tasks WHERE id = $1 AND user_id = $2',
    [taskId, userId]
  );

  if (taskResult.rows.length === 0) {
    const err = new Error('Task not found or unauthorized');
    err.statusCode = 404;
    throw err;
  }

  const parentTask = taskResult.rows[0];

  const systemPrompt = `You are WorkSphere AI, a technical project architect.
Break down the given parent task into smaller, actionable subtasks (for software/project tasks, cover relevant phases like frontend, backend, database, auth, testing, or deployment as appropriate).
Return ONLY valid JSON matching this exact structure:
{
  "subtasks": [
    {
      "title": "Actionable subtask title",
      "description": "What needs to be built or done",
      "estimatedMinutes": 90,
      "priority": "low" | "medium" | "high",
      "dependsOnIndices": [],
      "completionCriteria": "Clear, verifiable definition of done"
    }
  ]
}
Rules:
- Generate between 3 and 8 subtasks.
- dependsOnIndices must only reference 0-based indices of earlier subtasks (no cycles or self-references).`;

  const response = await generateCompletion({
    systemPrompt,
    userPrompt: `Parent Task Title: ${parentTask.title}\nDescription: ${parentTask.description || 'None'}\nCategory: ${parentTask.category || 'General'}`,
    expectJson: true,
    schema: breakdownPlanSchema,
    temperature: 0.3,
    maxTokens: 2000
  });

  await logAiUsage(userId, '/api/ai/breakdown-task', response);

  // Sanitize any invalid AI-proposed indices so preview is always acyclic
  const sanitizedSubtasks = response.data.subtasks.map((sub, idx) => ({
    ...sub,
    dependsOnIndices: (sub.dependsOnIndices || []).filter(
      (dep) => Number.isInteger(dep) && dep >= 0 && dep < idx
    )
  }));

  return {
    parentTask,
    subtasks: sanitizedSubtasks,
    meta: {
      provider: response.provider,
      model: response.model,
      usage: response.usage
    }
  };
}

async function saveTaskBreakdown(userId, parentTaskId, subtasks) {
  const depCheck = validateDependencies(subtasks);
  if (!depCheck.valid) {
    const err = new Error(depCheck.reason);
    err.statusCode = 400;
    throw err;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const parentCheck = await client.query(
      'SELECT id, category FROM tasks WHERE id = $1 AND user_id = $2',
      [parentTaskId, userId]
    );
    if (parentCheck.rows.length === 0) {
      const err = new Error('Parent task not found or unauthorized');
      err.statusCode = 404;
      throw err;
    }
    const parentCategory = parentCheck.rows[0].category || 'General';

    const existingResult = await client.query(
      'SELECT LOWER(TRIM(title)) AS normalized_title FROM tasks WHERE user_id = $1',
      [userId]
    );
    const existingTitles = new Set(existingResult.rows.map((r) => r.normalized_title));

    const savedSubtasks = [];
    const indexToTaskId = new Map();
    const skippedDuplicates = [];

    for (let i = 0; i < subtasks.length; i++) {
      const sub = subtasks[i];
      const norm = sub.title.trim().toLowerCase();
      if (existingTitles.has(norm)) {
        skippedDuplicates.push(sub.title);
        continue;
      }
      existingTitles.add(norm);

      const res = await client.query(
        `INSERT INTO tasks (title, description, status, priority, user_id, parent_task_id, category, estimated_minutes, completion_criteria)
         VALUES ($1, $2, 'todo', $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          sub.title.trim(),
          sub.description.trim(),
          sub.priority,
          userId,
          parentTaskId,
          parentCategory,
          sub.estimatedMinutes,
          sub.completionCriteria.trim()
        ]
      );
      const saved = res.rows[0];
      savedSubtasks.push(saved);
      indexToTaskId.set(i, saved.id);
    }

    for (let i = 0; i < subtasks.length; i++) {
      const taskId = indexToTaskId.get(i);
      if (!taskId) continue;
      for (const depIdx of subtasks[i].dependsOnIndices || []) {
        const depTaskId = indexToTaskId.get(depIdx);
        if (depTaskId && depTaskId !== taskId) {
          await client.query(
            `INSERT INTO task_dependencies (task_id, depends_on_task_id, user_id)
             VALUES ($1, $2, $3)
             ON CONFLICT (task_id, depends_on_task_id) DO NOTHING`,
            [taskId, depTaskId, userId]
          );
        }
      }
    }

    await client.query('COMMIT');
    return { savedSubtasks, skippedDuplicates };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  validateDependencies,
  generateTaskBreakdown,
  saveTaskBreakdown
};
