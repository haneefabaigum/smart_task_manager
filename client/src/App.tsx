import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import './App.css';
import Login from './auth/Login';
import Register from './auth/Register';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

interface Task {
  id: number;
  title: string;
  description: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
}

function TaskDashboard({ token, user, tasks, title, setTitle, description, setDescription, addTask, updateTask, deleteTask, filter, setFilter, loading, error, filteredTasks, statusColors }: any) {
  return (
    <div className="app">
      <header>
        <h1>🎯 Smart Task Manager</h1>
        <div className="header-buttons">
          <span className="user-name">👋 {user?.username || 'User'}</span>
          <button className="btn-logout" onClick={() => {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login';
          }}>Logout</button>
        </div>
      </header>

      {error && <div style={{ padding: '16px', background: '#fee2e2', color: '#991b1b', marginBottom: '16px', borderRadius: '8px' }}>⚠ {error}</div>}

      <div className="container">
        <div className="card add-task">
          <h3>➕ Add New Task</h3>
          <input type="text" placeholder="Task title" value={title} onChange={e => setTitle(e.target.value)} />
          <input type="text" placeholder="Description" value={description} onChange={e => setDescription(e.target.value)} />
          <button onClick={addTask} disabled={!title.trim() || loading}>{loading ? 'Adding...' : 'Add Task'}</button>
        </div>

        <div className="filters">
          {(['all', 'todo', 'in-progress', 'done'] as const).map(f => (
            <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
              {f === 'all' ? '📋 All' : f === 'todo' ? '📝 To Do' : f === 'in-progress' ? '⚡ In Progress' : '✅ Done'}
            </button>
          ))}
        </div>

        <div className="board">
          {filteredTasks.length === 0 ? (
            <div className="empty-state">{tasks.length === 0 ? '🎉 No tasks yet!' : `No ${filter} tasks`}</div>
          ) : (
            filteredTasks.map((task: Task) => (
              <div key={task.id} className="task-card">
                <div className="task-header">
                  <h4>{task.title}</h4>
                  <span className="status-badge" style={{ backgroundColor: statusColors[task.status] }}>{task.status.replace('-', ' ')}</span>
                </div>
                {task.description && <p className="task-desc">{task.description}</p>}
                <div className="task-actions">
                  {task.status !== 'done' && (
                    <button onClick={() => updateTask(task.id, { status: task.status === 'todo' ? 'in-progress' : 'done' })}>
                      {task.status === 'todo' ? '▶ Start' : '✅ Complete'}
                    </button>
                  )}
                  <button className="delete-btn" onClick={() => deleteTask(task.id)}>🗑 Delete</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [filter, setFilter] = useState<'all' | 'todo' | 'in-progress' | 'done'>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');

  const fetchTasks = useCallback(async () => {
    try {
      setError('');
      const res = await fetch(`${API_URL}/api/tasks`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to load tasks');
      const data = await res.json();
      if (Array.isArray(data)) setTasks(data);
    } catch (err) {
      setError('Unable to load tasks.');
    }
  }, [token]);

  useEffect(() => {
    if (token) fetchTasks();
  }, [token, fetchTasks]);

  const addTask = async () => {
    if (!title.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: title.trim(), description: description.trim(), status: 'todo', priority: 'medium' })
      });
      const newTask = await res.json();
      setTasks([newTask, ...tasks]);
      setTitle('');
      setDescription('');
    } catch (err) { setError('Failed to add task.'); } finally { setLoading(false); }
  };

  const updateTask = async (id: number, updates: Partial<Task>) => {
    try {
      const res = await fetch(`${API_URL}/api/tasks/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(updates)
      });
      const updatedTask = await res.json();
      setTasks(tasks.map(t => t.id === id ? updatedTask : t));
    } catch (err) { setError('Failed to update task.'); }
  };

  const deleteTask = async (id: number) => {
    try {
      await fetch(`${API_URL}/api/tasks/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      setTasks(tasks.filter(t => t.id !== id));
    } catch (err) { setError('Failed to delete task.'); }
  };

  const filteredTasks = filter === 'all' ? tasks : tasks.filter(t => t.status === filter);
  const statusColors = { todo: '#ffc107', 'in-progress': '#17a2b8', done: '#28a745' };

  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/dashboard" element={token ? <TaskDashboard token={token} user={user} tasks={tasks} title={title} setTitle={setTitle} description={description} setDescription={setDescription} addTask={addTask} updateTask={updateTask} deleteTask={deleteTask} filter={filter} setFilter={setFilter} loading={loading} error={error} filteredTasks={filteredTasks} statusColors={statusColors} /> : <Navigate to="/login" />} />
        <Route path="/" element={token ? <Navigate to="/dashboard" /> : <Navigate to="/login" />} />
      </Routes>
    </Router>
  );
}

export default App;