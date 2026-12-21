const pool = require('../../config/database');

async function getUserMemories(userId) {
  const result = await pool.query(
    `SELECT id, content, category, created_at
     FROM ai_memories
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 30`,
    [userId]
  );
  return result.rows;
}

async function addUserMemory(userId, { content, category = 'preference' }) {
  const clean = String(content || '').trim();
  const existing = await pool.query(
    'SELECT id FROM ai_memories WHERE user_id = $1 AND LOWER(TRIM(content)) = LOWER($2)',
    [userId, clean]
  );
  if (existing.rows.length > 0) {
    const err = new Error('This memory is already saved.');
    err.statusCode = 409;
    throw err;
  }

  const result = await pool.query(
    `INSERT INTO ai_memories (user_id, content, category)
     VALUES ($1, $2, $3)
     RETURNING id, content, category, created_at`,
    [userId, clean, category]
  );
  return result.rows[0];
}

async function deleteUserMemory(userId, memoryId) {
  const result = await pool.query(
    'DELETE FROM ai_memories WHERE id = $1 AND user_id = $2 RETURNING id',
    [memoryId, userId]
  );
  if (result.rows.length === 0) {
    const err = new Error('Memory not found or unauthorized');
    err.statusCode = 404;
    throw err;
  }
  return { deletedId: memoryId };
}

async function formatMemoriesForPrompt(userId) {
  try {
    const memories = await getUserMemories(userId);
    if (memories.length === 0) return '';
    return memories.map((m) => `- [${m.category}] ${m.content}`).join('\n');
  } catch {
    return '';
  }
}

module.exports = {
  getUserMemories,
  addUserMemory,
  deleteUserMemory,
  formatMemoriesForPrompt
};
