const pool = require('../../config/database');
const { generateCompletion } = require('./ai-provider.service');

function classifyScore(score) {
  if (score >= 80) return 'Critical';
  if (score >= 60) return 'High';
  if (score >= 35) return 'Medium';
  return 'Low';
}

/**
 * Deterministic 0-100 task prioritization algorithm.
 * Handles missing deadlines and completed tasks safely.
 */
function calculateTaskPriority(task, dependentCount = 0, now = new Date()) {
  if (task.status === 'done') {
    return {
      score: 0,
      classification: 'Low',
      reason: 'Task is already completed.'
    };
  }

  const reasons = [];
  let score = 0;

  // 1. Importance (up to 30 pts)
  const importanceMap = { high: 30, medium: 18, low: 8 };
  const importancePts = importanceMap[task.priority] ?? 18;
  score += importancePts;
  if (task.priority === 'high') {
    reasons.push('it is marked high importance');
  }

  // 2. Deadline urgency (up to 35 pts, handles missing deadlines gracefully)
  if (task.due_date) {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${String(task.due_date).slice(0, 10)}T00:00:00`);
    const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      score += 35;
      reasons.push(`it is overdue by ${Math.abs(diffDays)} day(s)`);
    } else if (diffDays <= 1) {
      score += 32;
      reasons.push('its deadline is within 24 hours');
    } else if (diffDays <= 3) {
      score += 25;
      reasons.push('its deadline is approaching soon');
    } else if (diffDays <= 7) {
      score += 16;
      reasons.push('it is due this week');
    } else {
      score += 6;
    }
  } else {
    score += 8;
  }

  // 3. Dependency blocking impact (up to 24 pts)
  if (dependentCount > 0) {
    score += Math.min(dependentCount * 12, 24);
    reasons.push(`it blocks ${dependentCount} dependent task${dependentCount > 1 ? 's' : ''}`);
  }

  // 4. Current status momentum (up to 8 pts)
  if (task.status === 'in-progress') {
    score += 8;
    reasons.push('it is already in progress');
  }

  // 5. Effort factor (up to 5 pts)
  if (typeof task.estimated_minutes === 'number' && task.estimated_minutes > 0) {
    if (task.estimated_minutes <= 45) {
      score += 5;
      reasons.push('it is a quick win');
    } else if (task.estimated_minutes >= 240) {
      score += 3;
      reasons.push('it requires significant effort');
    }
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  const classification = classifyScore(clampedScore);

  const reasonText =
    reasons.length > 0
      ? `"${task.title}" receives ${classification} priority because ${reasons.join(' and ')}.`
      : `"${task.title}" receives ${classification} priority based on standard workload balance.`;

  return {
    score: clampedScore,
    classification,
    reason: reasonText
  };
}

async function prioritizeUserTasks(userId) {
  const tasksResult = await pool.query(
    'SELECT * FROM tasks WHERE user_id = $1',
    [userId]
  );
  const tasks = tasksResult.rows;

  if (tasks.length === 0) {
    return { tasks: [], aiSummary: null };
  }

  const depsResult = await pool.query(
    `SELECT td.depends_on_task_id, COUNT(*)::int AS blocking_count
     FROM task_dependencies td
     JOIN tasks t ON t.id = td.task_id
     WHERE td.user_id = $1 AND t.status <> 'done'
     GROUP BY td.depends_on_task_id`,
    [userId]
  );
  const blockingMap = new Map(
    depsResult.rows.map((r) => [r.depends_on_task_id, r.blocking_count])
  );

  const prioritized = [];
  for (const task of tasks) {
    const blockingCount = blockingMap.get(task.id) || 0;
    const { score, classification, reason } = calculateTaskPriority(task, blockingCount);

    const updated = await pool.query(
      `UPDATE tasks
       SET priority_score = $1, priority_reason = $2
       WHERE id = $3 AND user_id = $4
       RETURNING *`,
      [score, reason, task.id, userId]
    );

    prioritized.push({
      ...updated.rows[0],
      priority_classification: classification
    });
  }

  prioritized.sort((a, b) => (b.priority_score ?? 0) - (a.priority_score ?? 0));

  // Optional brief AI focus summary (non-blocking if AI is unavailable)
  let aiSummary = null;
  const pendingTop = prioritized.filter((t) => t.status !== 'done').slice(0, 3);
  if (pendingTop.length > 0) {
    try {
      const summaryPrompt = pendingTop
        .map((t, i) => `${i + 1}. ${t.title} (Score: ${t.priority_score}/100, ${t.priority_classification})`)
        .join('\n');
      const aiRes = await generateCompletion({
        systemPrompt: 'You are WorkSphere AI. Give a concise 2-sentence focus recommendation based ONLY on the provided tasks.',
        userPrompt: `Top prioritized tasks:\n${summaryPrompt}`,
        temperature: 0.3,
        maxTokens: 160
      });
      aiSummary = aiRes.text;
    } catch {
      aiSummary = `Focus first on "${pendingTop[0].title}" (Score ${pendingTop[0].priority_score}/100).`;
    }
  }

  return {
    tasks: prioritized,
    aiSummary
  };
}

module.exports = {
  classifyScore,
  calculateTaskPriority,
  prioritizeUserTasks
};
