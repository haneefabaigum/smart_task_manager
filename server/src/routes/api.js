const express = require('express');
const pool = require('../config/database');

let io;

module.exports.setIo = (socketIo) => {
  io = socketIo;
};

const router = express.Router();

router.get('/tasks', async (req, res) => {
  try {
    const userId = parseInt(req.query.userId) || 1;
    const result = await pool.query(
      'SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    res.json(result.rows);
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/tasks', async (req, res) => {
  try {
    const { title, description, status = 'todo', priority = 'medium', userId = 1 } = req.body;

    const result = await pool.query(
      'INSERT INTO tasks (title, description, status, priority, user_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [title, description, status, priority, userId]
    );
    const task = result.rows[0];

    const allTasksResult = await pool.query('SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
    io.emit('tasks-updated', allTasksResult.rows);

    res.status(201).json(task);
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/tasks/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { userId = 1, ...updates } = req.body;

    const fields = [];
    const values = [];
    let paramIndex = 1;

    for (const [key, value] of Object.entries(updates)) {
      fields.push(`${key} = $${paramIndex}`);
      values.push(value);
      paramIndex++;
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(id);
    values.push(userId);

    const result = await pool.query(
      `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${paramIndex} AND user_id = $${paramIndex + 1} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const allTasksResult = await pool.query('SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
    io.emit('tasks-updated', allTasksResult.rows);

    res.json(result.rows[0]);
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.delete('/tasks/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { userId = 1 } = req.body;

    const result = await pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING *', [id, userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const allTasksResult = await pool.query('SELECT * FROM tasks WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
    io.emit('tasks-updated', allTasksResult.rows);

    res.json({ message: 'Task deleted' });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;