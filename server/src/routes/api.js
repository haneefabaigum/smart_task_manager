const express = require('express');

let io;

// Function to set io reference - called from server.js
const setIo = (socketIo) => {
  io = socketIo;
};

let tasks = [];
let nextTaskId = 1;

const router = express.Router();

router.get('/tasks', (req, res) => res.json(tasks));

router.post('/tasks', (req, res) => {
  const { title, description, status = 'todo', priority = 'medium' } = req.body;
  const task = { id: nextTaskId++, title, description, status, priority, createdAt: new Date().toISOString() };
  tasks.push(task);
  if (io) io.emit('tasks-updated', tasks);
  res.status(201).json(task);
});

router.put('/tasks/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const index = tasks.findIndex(t => t.id === id);
  if (index === -1) return res.status(404).json({ message: 'Task not found' });
  tasks[index] = { ...tasks[index], ...req.body };
  if (io) io.emit('tasks-updated', tasks);
  res.json(tasks[index]);
});

router.delete('/tasks/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const index = tasks.findIndex(t => t.id === id);
  if (index === -1) return res.status(404).json({ message: 'Task not found' });
  const deleted = tasks.splice(index, 1)[0];
  if (io) io.emit('tasks-updated', tasks);
  res.json(deleted);
});

module.exports = router;
module.exports.setIo = setIo;