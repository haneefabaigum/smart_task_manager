const express = require('express');
const pool = require('../config/database');
const authenticate = require('../middleware/auth');
const { generateTasksFromGoal } = require('../services/aiServices');
const { calculateTaskPriority } = require('../services/ai/prioritization.service');
const eventBus = require('../events/eventBus');
const { invalidateUserCache } = require('../services/ai/ai-cache.service');

let io;
module.exports.setIo = (socketIo) => { io = socketIo; };

const router = express.Router();

// 🔒 Protect ALL task routes with JWT authentication
router.use(authenticate);

// GET tasks ONLY for the logged-in user (including unfinished blocker titles)
router.get('/tasks', async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await pool.query(
      `SELECT t.*,
              COALESCE(
                (
                  SELECT json_agg(prereq.title)
                  FROM task_dependencies td
                  JOIN tasks prereq ON prereq.id = td.depends_on_task_id
                  WHERE td.task_id = t.id AND prereq.status <> 'done'
                ),
                '[]'::json
              ) AS blocked_by_titles
       FROM tasks t
       WHERE t.user_id = $1
       ORDER BY t.created_at DESC`,
      [userId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

// POST new task for the logged-in user
router.post('/tasks', async (req, res) => {
  try {
    const userId = req.user.id;
    const { title, description = '', status = 'todo', priority = 'medium' } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Task title is required' });
    }

    const result = await pool.query(
      'INSERT INTO tasks (title, description, status, priority, user_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [title.trim(), description.trim(), status, priority, userId]
    );
    const task = result.rows[0];

    if (io) {
      const allTasks = await pool.query('SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
      io.to(`user:${userId}`).emit('tasks-updated', allTasks.rows);
    }

    res.status(201).json(task);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

// POST /api/tasks/ai-generate - Generate sub-tasks from a high-level goal using AI
router.post('/tasks/ai-generate', async (req, res) => {
  try {
    const userId = req.user.id;
    const { goal } = req.body;

    if (!goal || !goal.trim()) {
      return res.status(400).json({ error: 'Goal description is required' });
    }

    // Call Gemini AI service
    const generatedTasks = await generateTasksFromGoal(goal.trim());

    // Insert generated tasks into database
    const savedTasks = [];
    for (const item of generatedTasks) {
      const result = await pool.query(
        'INSERT INTO tasks (title, description, status, priority, user_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [item.title, item.description || 'AI Generated Sub-task', 'todo', item.priority || 'medium', userId]
      );
      savedTasks.push(result.rows[0]);
    }

    // Emit updated tasks list via Socket.io
    if (io) {
      const allTasks = await pool.query('SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
      io.to(`user:${userId}`).emit('tasks-updated', allTasks.rows);
    }

    res.status(201).json({
      message: `Generated ${savedTasks.length} tasks successfully!`,
      tasks: savedTasks
    });
  } catch (error) {
    console.error('AI Generation Error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate tasks using AI' });
  }
});

// PUT update task ONLY if it belongs to the logged-in user
router.put('/tasks/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const userId = req.user.id;
    const { status, title, description, priority, category, estimated_minutes, due_date } = req.body;

    const fields = [];
    const values = [];
    let paramIndex = 1;

    if (status !== undefined) {
      fields.push(`status = $${paramIndex++}`);
      values.push(status);
      if (status === 'done') {
        fields.push('completed_at = CURRENT_TIMESTAMP');
      } else {
        fields.push('completed_at = NULL');
      }
    }
    if (title !== undefined) { fields.push(`title = $${paramIndex++}`); values.push(title.trim()); }
    if (description !== undefined) { fields.push(`description = $${paramIndex++}`); values.push(description.trim()); }
    if (priority !== undefined) { fields.push(`priority = $${paramIndex++}`); values.push(priority); }
    if (category !== undefined) { fields.push(`category = $${paramIndex++}`); values.push(category ? category.trim() : null); }
    if (estimated_minutes !== undefined) { fields.push(`estimated_minutes = $${paramIndex++}`); values.push(estimated_minutes || null); }
    if (due_date !== undefined) { fields.push(`due_date = $${paramIndex++}`); values.push(due_date || null); }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(id);
    values.push(userId);

    const queryText = `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${paramIndex++} AND user_id = $${paramIndex++} RETURNING *`;
    const result = await pool.query(queryText, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found or unauthorized' });
    }

    const updatedTask = result.rows[0];
    const automationEvents = [];

    // Stage 3 Workflow Automation: when a task is completed, auto-unblock & re-score dependents
    if (status === 'done') {
      const dependentsRes = await pool.query(
        `SELECT t.*
         FROM task_dependencies td
         JOIN tasks t ON t.id = td.task_id
         WHERE td.depends_on_task_id = $1 AND td.user_id = $2 AND t.status <> 'done'`,
        [id, userId]
      );

      for (const depTask of dependentsRes.rows) {
        const remainingBlockersRes = await pool.query(
          `SELECT COUNT(*)::int AS cnt
           FROM task_dependencies td
           JOIN tasks prereq ON prereq.id = td.depends_on_task_id
           WHERE td.task_id = $1 AND prereq.status <> 'done'`,
          [depTask.id]
        );
        if ((remainingBlockersRes.rows[0]?.cnt || 0) === 0) {
          const prio = calculateTaskPriority(depTask, 0);
          await pool.query(
            'UPDATE tasks SET priority_score = $1, priority_reason = $2 WHERE id = $3 AND user_id = $4',
            [prio.score, prio.reason, depTask.id, userId]
          );
          automationEvents.push({
            type: 'unblocked',
            taskId: depTask.id,
            title: depTask.title
          });
        }
      }
      eventBus.emit('task.completed', { userId, taskId: id, unblockedCount: automationEvents.length });
    }
    invalidateUserCache(userId);

    if (io) {
      const allTasks = await pool.query(
        `SELECT t.*,
                COALESCE(
                  (
                    SELECT json_agg(prereq.title)
                    FROM task_dependencies td
                    JOIN tasks prereq ON prereq.id = td.depends_on_task_id
                    WHERE td.task_id = t.id AND prereq.status <> 'done'
                  ),
                  '[]'::json
                ) AS blocked_by_titles
         FROM tasks t
         WHERE t.user_id = $1
         ORDER BY t.created_at DESC`,
        [userId]
      );
      io.to(`user:${userId}`).emit('tasks-updated', allTasks.rows);
    }

    res.json({ ...updatedTask, automationEvents });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// DELETE task ONLY if it belongs to the logged-in user
router.delete('/tasks/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const userId = req.user.id;

    const result = await pool.query(
      'DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found or unauthorized' });
    }

    if (io) {
      const allTasks = await pool.query('SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
      io.to(`user:${userId}`).emit('tasks-updated', allTasks.rows);
    }

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

module.exports = router;