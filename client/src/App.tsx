import React, { useState, useEffect } from 'react';
import './App.css';

interface Task {
  id: number;
  title: string;
  description: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
}

const API_URL = process.env.REACT_APP_API_URL || '';

function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [filter, setFilter] = useState<'all' | 'todo' | 'in-progress' | 'done'>('all');

  useEffect(() => {
    fetchTasks();
  }, []);

  const fetchTasks = async () => {
    const res = await fetch(`${API_URL}/api/tasks`);
    const data = await res.json();
    setTasks(data);
  };

  const addTask = async () => {
    if (!title.trim()) return;
    const res = await fetch(`${API_URL}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        title: title.trim(), 
        description: description.trim(), 
        status: 'todo', 
        priority: 'medium' 
      })
    });
    const newTask = await res.json();
    setTasks([...tasks, newTask]);
    setTitle('');
    setDescription('');
  };

  const updateTask = async (id: number, updates: Partial<Task>) => {
    await fetch(`${API_URL}/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    setTasks(tasks.map(t => t.id === id ? { ...t, ...updates } : t));
  };

  const deleteTask = async (id: number) => {
    await fetch(`${API_URL}/api/tasks/${id}`, { method: 'DELETE' });
    setTasks(tasks.filter(t => t.id !== id));
  };

  const filteredTasks = filter === 'all' 
    ? tasks 
    : tasks.filter(t => t.status === filter);

  const statusColors = {
    todo: '#ffc107',
    'in-progress': '#17a2b8',
    done: '#28a745'
  };

  return (
    <div className="app">
      <header>
        <h1>🎯 Smart Task Manager</h1>
        <p>Stay organized, get things done</p>
      </header>

      <div className="container">
        <div className="card add-task">
          <h3>➕ Add New Task</h3>
          <input
            type="text"
            placeholder="Task title (required)"
            value={title}
            onChange={e => setTitle(e.target.value)}
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
          <button onClick={addTask} disabled={!title.trim()}>
            Add Task
          </button>
        </div>

        <div className="filters">
          {(['all', 'todo', 'in-progress', 'done'] as const).map(f => (
            <button
              key={f}
              className={filter === f ? 'active' : ''}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? '📋 All' : f === 'todo' ? '📝 To Do' : f === 'in-progress' ? '⚡ In Progress' : '✅ Done'}
            </button>
          ))}
        </div>

        <div className="board">
          {filteredTasks.length === 0 ? (
            <div className="empty-state">
              {tasks.length === 0 ? '🎉 No tasks yet! Add your first task above.' : `No ${filter} tasks`}
            </div>
          ) : (
            filteredTasks.map(task => (
              <div key={task.id} className="task-card">
                <div className="task-header">
                  <h4>{task.title}</h4>
                  <span 
                    className="status-badge"
                    style={{ backgroundColor: statusColors[task.status] }}
                  >
                    {task.status.replace('-', ' ')}
                  </span>
                </div>
                {task.description && <p className="task-desc">{task.description}</p>}
                <div className="task-actions">
                  {task.status !== 'done' && (
                    <button onClick={() => updateTask(task.id, { 
                      status: task.status === 'todo' ? 'in-progress' : 'done' 
                    })}>
                      {task.status === 'todo' ? '▶ Start' : '✅ Complete'}
                    </button>
                  )}
                  <button className="delete-btn" onClick={() => deleteTask(task.id)}>
                    🗑 Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default App;