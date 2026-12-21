const pool = require('../../config/database');
const { generateCompletion } = require('./ai-provider.service');
const { generatedPlanSchema } = require('../../validators/ai.validator');
const { formatMemoriesForPrompt } = require('./memory.service');

const normalizeTitle = (title) => String(title || '').trim().toLowerCase();

async function logAiUsage(userId, endpoint, response) {
  try {
    await pool.query(
      `INSERT INTO ai_usage_logs (user_id, endpoint, provider, model, prompt_tokens, completion_tokens, total_tokens)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        userId,
        endpoint,
        response?.provider || null,
        response?.model || null,
        response?.usage?.promptTokens ?? null,
        response?.usage?.completionTokens ?? null,
        response?.usage?.totalTokens ?? null
      ]
    );
  } catch (err) {
    console.warn('[AI Usage Log] failed:', err.message);
  }
}

async function getExistingTaskTitles(userId, client = pool) {
  const result = await client.query(
    'SELECT LOWER(TRIM(title)) AS normalized_title FROM tasks WHERE user_id = $1',
    [userId]
  );
  return new Set(result.rows.map((r) => r.normalized_title));
}

async function generateTaskPlan(userId, goal) {
  const today = new Date().toISOString().slice(0, 10);
  const memoryText = await formatMemoriesForPrompt(userId);

  const systemPrompt = `You are WorkSphere AI, a senior productivity planner.
Convert the user's goal into a structured, realistic task plan.
Today's date is ${today}.
Return ONLY valid JSON matching this exact structure:
{
  "mainTask": {
    "title": "Main goal title",
    "description": "Clear summary of the goal",
    "category": "e.g. Career, Engineering, Study, Health, Personal",
    "priority": "low" | "medium" | "high",
    "estimatedMinutes": 300,
    "suggestedStartDate": "YYYY-MM-DD",
    "suggestedDueDate": "YYYY-MM-DD",
    "resources": [
      { "title": "Resource name (e.g. NeetCode 150 / Striver A2Z DSA Sheet)", "type": "practice", "url": "https://neetcode.io/practice" }
    ]
  },
  "studyStyle": "Best study or execution method for this goal (e.g., Active Recall + Timed PYQ Drills + Error Log)",
  "recommendedFiles": [
    "Useful file/sheet/material name (e.g., Physics Formula Sheet, Chapter-wise PYQ Tracker, NCERT Notes)"
  ],
  "subtasks": [
    {
      "title": "Actionable subtask title",
      "description": "Specific steps to complete",
      "priority": "low" | "medium" | "high",
      "estimatedMinutes": 60,
      "suggestedStartDate": "YYYY-MM-DD",
      "suggestedDueDate": "YYYY-MM-DD",
      "category": "Sub-category",
      "dependsOnIndices": [],
      "resources": [
        { "title": "Recommended tutorial or practice set", "type": "article" | "video" | "practice" | "course" | "docs", "url": "https://..." }
      ]
    }
  ]
}
Rules:
- If the user asks to study or learn a topic (such as DSA, System Design, or Web Development), include 1 to 3 well-known, real study/practice resources (e.g., LeetCode, NeetCode, Striver A2Z, GeeksforGeeks, Official Docs) for the mainTask and each subtask.
- If the user asks for a multi-day plan (e.g., 15 days or 30 days), generate one focused, actionable subtask per day or milestone (up to 30 subtasks max) with sequential suggestedStartDate and suggestedDueDate starting from ${today}.
- Otherwise, generate between 3 and 8 concrete, non-duplicate subtasks.
- dependsOnIndices must only reference 0-based indices of earlier subtasks in the subtasks array (e.g., [0]).
- Keep dates realistic starting from ${today}.`;

  const response = await generateCompletion({
    systemPrompt,
    userPrompt: `Goal: ${goal}${memoryText ? `\n\nUser Preferences & Context:\n${memoryText}` : ''}`,
    expectJson: true,
    schema: generatedPlanSchema,
    temperature: 0.3,
    maxTokens: 4096
  });

  await logAiUsage(userId, '/api/ai/generate-tasks', response);

  const existingTitles = await getExistingTaskTitles(userId);
  const seenInPlan = new Set();
  const duplicateTitlesSkipped = [];

  const filteredSubtasks = [];
  const indexMap = new Map();

  response.data.subtasks.forEach((subtask, originalIdx) => {
    const norm = normalizeTitle(subtask.title);
    if (seenInPlan.has(norm) || existingTitles.has(norm)) {
      duplicateTitlesSkipped.push(subtask.title);
      return;
    }
    seenInPlan.add(norm);
    const newIdx = filteredSubtasks.length;
    indexMap.set(originalIdx, newIdx);
    filteredSubtasks.push({
      ...subtask,
      dependsOnIndices: (subtask.dependsOnIndices || [])
        .map((depIdx) => indexMap.get(depIdx))
        .filter((mapped) => mapped !== undefined && mapped < newIdx)
    });
  });

  return {
    mainTask: {
      ...response.data.mainTask,
      alreadyExists: existingTitles.has(normalizeTitle(response.data.mainTask.title))
    },
    subtasks: filteredSubtasks,
    studyStyle: response.data.studyStyle || '',
    recommendedFiles: response.data.recommendedFiles || [],
    duplicateTitlesSkipped,
    meta: {
      provider: response.provider,
      model: response.model,
      usage: response.usage
    }
  };
}

async function saveGeneratedTaskPlan(userId, plan) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existingTitles = await getExistingTaskTitles(userId, client);
    const skippedDuplicates = [];

    const mainNorm = normalizeTitle(plan.mainTask.title);
    if (existingTitles.has(mainNorm)) {
      const err = new Error(`A task titled "${plan.mainTask.title}" already exists.`);
      err.statusCode = 409;
      throw err;
    }

    const mainResult = await client.query(
      `INSERT INTO tasks (title, description, status, priority, user_id, category, estimated_minutes, start_date, due_date)
       VALUES ($1, $2, 'todo', $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        plan.mainTask.title.trim(),
        plan.mainTask.description.trim(),
        plan.mainTask.priority,
        userId,
        plan.mainTask.category,
        plan.mainTask.estimatedMinutes,
        plan.mainTask.suggestedStartDate || null,
        plan.mainTask.suggestedDueDate || null
      ]
    );
    const savedMainTask = mainResult.rows[0];
    existingTitles.add(mainNorm);

    const savedSubtasks = [];
    const indexToTaskId = new Map();

    for (let i = 0; i < plan.subtasks.length; i++) {
      const sub = plan.subtasks[i];
      const norm = normalizeTitle(sub.title);
      if (existingTitles.has(norm)) {
        skippedDuplicates.push(sub.title);
        continue;
      }
      existingTitles.add(norm);

      const resourceLines =
        Array.isArray(sub.resources) && sub.resources.length > 0
          ? `\nResources: ${sub.resources.map((r) => (r.url ? `${r.title} (${r.url})` : r.title)).join(' | ')}`
          : '';

      const subResult = await client.query(
        `INSERT INTO tasks (title, description, status, priority, user_id, parent_task_id, category, estimated_minutes, start_date, due_date)
         VALUES ($1, $2, 'todo', $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          sub.title.trim(),
          `${sub.description.trim()}${resourceLines}`,
          sub.priority,
          userId,
          savedMainTask.id,
          sub.category || plan.mainTask.category,
          sub.estimatedMinutes,
          sub.suggestedStartDate || null,
          sub.suggestedDueDate || null
        ]
      );
      const savedSub = subResult.rows[0];
      savedSubtasks.push(savedSub);
      indexToTaskId.set(i, savedSub.id);
    }

    // Persist valid subtask dependencies
    for (let i = 0; i < plan.subtasks.length; i++) {
      const taskId = indexToTaskId.get(i);
      if (!taskId) continue;
      const deps = plan.subtasks[i].dependsOnIndices || [];
      for (const depIdx of deps) {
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

    return {
      mainTask: savedMainTask,
      subtasks: savedSubtasks,
      skippedDuplicates
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  generateTaskPlan,
  saveGeneratedTaskPlan,
  logAiUsage
};
