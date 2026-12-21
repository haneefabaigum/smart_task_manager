const pool = require('../../config/database');
const { generateCompletion } = require('./ai-provider.service');
const { logAiUsage } = require('./task-generation.service');
const { formatMemoriesForPrompt } = require('./memory.service');

/**
 * Controlled backend data retrieval strictly scoped to userId.
 */
async function getUserProductivityContext(userId) {
  const today = new Date().toISOString().slice(0, 10);

  const statsRes = await pool.query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'todo')::int AS todo,
       COUNT(*) FILTER (WHERE status = 'in-progress')::int AS in_progress,
       COUNT(*) FILTER (WHERE status = 'done')::int AS done,
       COUNT(*) FILTER (WHERE status <> 'done' AND due_date IS NOT NULL AND due_date < CURRENT_DATE)::int AS overdue,
       COUNT(*) FILTER (WHERE status = 'done' AND completed_at >= CURRENT_DATE - INTERVAL '7 days')::int AS completed_last_7_days
     FROM tasks
     WHERE user_id = $1`,
    [userId]
  );

  const pendingRes = await pool.query(
    `SELECT id, title, status, priority, priority_score, category, estimated_minutes, due_date
     FROM tasks
     WHERE user_id = $1 AND status <> 'done'
     ORDER BY COALESCE(priority_score, 0) DESC, due_date ASC NULLS LAST, created_at DESC
     LIMIT 20`,
    [userId]
  );

  const overdueRes = await pool.query(
    `SELECT id, title, priority, due_date
     FROM tasks
     WHERE user_id = $1 AND status <> 'done' AND due_date IS NOT NULL AND due_date < CURRENT_DATE
     ORDER BY due_date ASC
     LIMIT 10`,
    [userId]
  );

  const blockersRes = await pool.query(
    `SELECT t.id, t.title, COUNT(td.task_id)::int AS blocking_count
     FROM task_dependencies td
     JOIN tasks t ON t.id = td.depends_on_task_id
     JOIN tasks child ON child.id = td.task_id
     WHERE td.user_id = $1 AND t.status <> 'done' AND child.status <> 'done'
     GROUP BY t.id, t.title
     ORDER BY blocking_count DESC
     LIMIT 10`,
    [userId]
  );

  return {
    today,
    stats: statsRes.rows[0],
    pendingTasks: pendingRes.rows,
    overdueTasks: overdueRes.rows,
    blockingTasks: blockersRes.rows
  };
}

function buildDeterministicFallbackReply(question, context) {
  const q = question.toLowerCase();
  const { stats, pendingTasks, overdueTasks, blockingTasks } = context;

  if (q.includes('overdue')) {
    if (overdueTasks.length === 0) {
      return `You have no overdue tasks right now (${stats.todo + stats.in_progress} pending total).`;
    }
    const list = overdueTasks
      .map((t) => `- ${t.title} (due ${String(t.due_date).slice(0, 10)}, ${t.priority} priority)`)
      .join('\n');
    return `You have ${overdueTasks.length} overdue task(s):\n${list}`;
  }

  if (q.includes('block')) {
    if (blockingTasks.length === 0) {
      return 'No unfinished tasks are currently blocking other tasks.';
    }
    const list = blockingTasks
      .map((b) => `- ${b.title} (blocks ${b.blocking_count} pending task(s))`)
      .join('\n');
    return `These tasks are currently blocking other work:\n${list}`;
  }

  if (q.includes('summary') || q.includes('weekly') || q.includes('progress')) {
    return `Progress summary: ${stats.done} of ${stats.total} tasks completed (${stats.completed_last_7_days} completed in the last 7 days). You have ${stats.in_progress} in progress, ${stats.todo} to do, and ${stats.overdue} overdue.`;
  }

  if (pendingTasks.length === 0) {
    return `All ${stats.total} of your tasks are completed! Create a new goal in the AI Plan Generator when you're ready.`;
  }

  const top = pendingTasks.slice(0, 3);
  const topList = top
    .map((t, i) => `${i + 1}. ${t.title} (${t.priority} priority${t.priority_score != null ? `, score ${t.priority_score}/100` : ''})`)
    .join('\n');
  return `Based on your current tasks, focus on:\n${topList}`;
}

async function askAssistant(userId, { message, conversationId = null }) {
  let activeConversationId = conversationId;

  if (activeConversationId) {
    const convCheck = await pool.query(
      'SELECT id FROM ai_conversations WHERE id = $1 AND user_id = $2',
      [activeConversationId, userId]
    );
    if (convCheck.rows.length === 0) {
      activeConversationId = null;
    }
  }

  if (!activeConversationId) {
    const newConv = await pool.query(
      'INSERT INTO ai_conversations (user_id, title) VALUES ($1, $2) RETURNING id',
      [userId, message.slice(0, 60)]
    );
    activeConversationId = newConv.rows[0].id;
  }

  const historyRes = await pool.query(
    `SELECT role, content
     FROM ai_messages
     WHERE conversation_id = $1 AND user_id = $2
     ORDER BY created_at DESC
     LIMIT 6`,
    [activeConversationId, userId]
  );
  const recentHistory = historyRes.rows.reverse();

  await pool.query(
    'INSERT INTO ai_messages (conversation_id, user_id, role, content) VALUES ($1, $2, $3, $4)',
    [activeConversationId, userId, 'user', message]
  );

  const context = await getUserProductivityContext(userId);
  const memoryText = await formatMemoriesForPrompt(userId);

  const contextBlock = JSON.stringify({
    today: context.today,
    stats: context.stats,
    overdueTasks: context.overdueTasks.map((t) => ({
      title: t.title,
      priority: t.priority,
      dueDate: t.due_date ? String(t.due_date).slice(0, 10) : null
    })),
    blockingTasks: context.blockingTasks,
    topPendingTasks: context.pendingTasks.slice(0, 12).map((t) => ({
      title: t.title,
      status: t.status,
      priority: t.priority,
      priorityScore: t.priority_score,
      estimatedMinutes: t.estimated_minutes,
      dueDate: t.due_date ? String(t.due_date).slice(0, 10) : null
    }))
  });

  const historyText = recentHistory.length
    ? recentHistory.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n')
    : 'None';

  let reply;
  let source = 'ai';

  try {
    const aiRes = await generateCompletion({
      systemPrompt: `You are WorkSphere AI, a concise, helpful productivity assistant.
Answer the user's question using ONLY the verified database context provided below.
Rules:
- Never invent or guess task names, counts, or deadlines not present in the context.
- If the user has 0 tasks or 0 overdue tasks, state that clearly.
- Give practical, actionable advice based on priorities, overdue items, and blockers.`,
      userPrompt: `User Context:\n${contextBlock}\n\nUser Saved Memories:\n${memoryText || 'None'}\n\nRecent Conversation:\n${historyText}\n\nUser Question: ${message}`,
      temperature: 0.3,
      maxTokens: 700
    });
    reply = aiRes.text;
    await logAiUsage(userId, '/api/ai/assistant', aiRes);
  } catch {
    reply = buildDeterministicFallbackReply(message, context);
    source = 'fallback';
  }

  await pool.query(
    'INSERT INTO ai_messages (conversation_id, user_id, role, content) VALUES ($1, $2, $3, $4)',
    [activeConversationId, userId, 'assistant', reply]
  );

  await pool.query(
    'UPDATE ai_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2',
    [activeConversationId, userId]
  );

  return {
    conversationId: activeConversationId,
    reply,
    source,
    stats: context.stats
  };
}

async function getConversationHistory(userId, conversationId = null) {
  let targetId = conversationId;

  if (!targetId) {
    const latest = await pool.query(
      'SELECT id FROM ai_conversations WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1',
      [userId]
    );
    if (latest.rows.length === 0) {
      return { conversationId: null, messages: [] };
    }
    targetId = latest.rows[0].id;
  }

  const msgs = await pool.query(
    `SELECT id, role, content, created_at
     FROM ai_messages
     WHERE conversation_id = $1 AND user_id = $2
     ORDER BY created_at ASC`,
    [targetId, userId]
  );

  return {
    conversationId: targetId,
    messages: msgs.rows
  };
}

module.exports = {
  getUserProductivityContext,
  buildDeterministicFallbackReply,
  askAssistant,
  getConversationHistory
};
