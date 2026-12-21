import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useNavigate } from 'react-router-dom';
import { Toaster, toast } from 'react-hot-toast';
import { io } from 'socket.io-client';
import './App.css';
import Login from './auth/Login';
import Register from './auth/Register';
import { api, BreakdownSubtask } from './services/api';
import Sidebar, { NavSection } from './components/Sidebar';
import AiTaskGenerator from './components/AiTaskGenerator';
import TaskBreakdownModal from './components/TaskBreakdownModal';
import PlanSheet from './components/PlanSheet';
import SmartSchedule from './components/SmartSchedule';
import AiAssistant from './components/AiAssistant';
import InsightsDashboard from './components/InsightsDashboard';
import ProductivityTwin from './components/ProductivityTwin';
import DeadlineRiskRadar from './components/DeadlineRiskRadar';
import KanbanBoard from './components/KanbanBoard';
import EditTaskModal from './components/EditTaskModal';
import AdminDashboard from './components/AdminDashboard';
import CommandPalette from './components/CommandPalette';
import AboutProject from './components/AboutProject';

interface Task {
  id: number;
  title: string;
  description: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  parent_task_id?: number | null;
  category?: string | null;
  estimated_minutes?: number | null;
  completion_criteria?: string | null;
  start_date?: string | null;
  due_date?: string | null;
  priority_score?: number | null;
  priority_reason?: string | null;
  blocked_by_titles?: string[];
  createdAt?: string;
}

const getScoreTier = (score?: number | null) => {
  if (score === null || score === undefined) return null;
  if (score >= 80) return { label: 'Critical', cls: 'critical' };
  if (score >= 60) return { label: 'High', cls: 'high' };
  if (score >= 35) return { label: 'Medium', cls: 'medium' };
  return { label: 'Low', cls: 'low' };
};

const SECTION_TITLES: Record<NavSection, string> = {
  overview: '🏠 Dashboard Overview',
  'ai-generator': '✨ AI Plan Generator',
  board: '📋 Task Board',
  prioritize: '🎯 Smart Prioritization',
  schedule: '🕒 Smart Daily Schedule',
  assistant: '🤖 AI Productivity Assistant',
  twin: '🧬 AI Productivity Twin',
  insights: '📊 Productivity Insights',
  risks: '⚠️ Deadline Risk Radar',
  'plan-sheet': '📅 30-Day Plan Sheet',
  admin: '🛡️ Admin Control Panel',
  about: 'ℹ️ About WorkSphere AI'
};

function TaskDashboard({
  token,
  user,
  tasks,
  title,
  setTitle,
  description,
  setDescription,
  fetchTasks,
  addTask,
  updateTask,
  deleteTask,
  onEditTask,
  onBreakdownTask,
  breakingDownId,
  onPrioritizeTasks,
  prioritizing,
  prioritySummary,
  onRunAutonomous,
  runningAutonomous,
  autonomousReport,
  predictiveBriefing,
  onQuickAddTask,
  searchQuery,
  setSearchQuery,
  filter,
  setFilter,
  loading,
  filteredTasks,
  statusColors,
  onRequireAuth
}: any) {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [boardLayout, setBoardLayout] = useState<'list' | 'kanban'>('kanban');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('worksphere_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('worksphere_theme', next);
      return next;
    });
  };

  const subtasksByParent = tasks.reduce((acc: Record<number, Task[]>, t: Task) => {
    if (t.parent_task_id) {
      acc[t.parent_task_id] = acc[t.parent_task_id] || [];
      acc[t.parent_task_id].push(t);
    }
    return acc;
  }, {});

  const visibleTasks = filteredTasks.filter(
    (t: Task) => !t.parent_task_id || !tasks.some((p: Task) => p.id === t.parent_task_id)
  );

  const todoCount = tasks.filter((t: Task) => t.status === 'todo').length;
  const inProgressCount = tasks.filter((t: Task) => t.status === 'in-progress').length;
  const doneCount = tasks.filter((t: Task) => t.status === 'done').length;
  const completionRate = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  // Dynamic time-of-day greeting + Today's Focus & Remaining tasks
  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const todayIso = new Date().toISOString().slice(0, 10);
  const pendingList = tasks.filter((t: Task) => t.status !== 'done');
  const dueTodayOrOverdue = pendingList.filter(
    (t: Task) => t.due_date && String(t.due_date).slice(0, 10) <= todayIso
  );
  const todayFocus = (dueTodayOrOverdue.length > 0 ? dueTodayOrOverdue : pendingList).slice(0, 3);

  // Parent projects for Project Progress Visualization
  const parentProjects = tasks
    .filter((t: Task) => !t.parent_task_id && (subtasksByParent[t.id]?.length || 0) > 0)
    .slice(0, 4)
    .map((p: Task) => {
      const subs = subtasksByParent[p.id] || [];
      const doneSubs = subs.filter((s: Task) => s.status === 'done').length;
      return {
        id: p.id,
        title: p.title,
        doneSubs,
        totalSubs: subs.length,
        pct: Math.round((doneSubs / subs.length) * 100)
      };
    });

  // Activity Timeline items from autonomous cycle + recent tasks
  const timelineItems = [
    ...(autonomousReport?.actions || []).map((a: any, i: number) => ({
      id: `auto-${i}`,
      dot: 'violet',
      title: `${a.step}: ${a.detail}`,
      meta: 'Autonomous AI Cycle'
    })),
    ...tasks.slice(0, 4).map((t: Task) => ({
      id: `task-${t.id}`,
      dot: t.status === 'done' ? 'emerald' : t.status === 'in-progress' ? 'indigo' : 'amber',
      title: t.title,
      meta: `${t.status.replace('-', ' ')}${t.category ? ` · ${t.category}` : ''}`
    }))
  ].slice(0, 5);

  const renderAddTaskCard = () => (
    <div className="card add-task">
      <h3>➕ Add New Task</h3>
      <div className="add-task-row">
        <input
          type="text"
          placeholder="Task title"
          value={title}
          onFocus={() => {
            if (!token) onRequireAuth();
          }}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          type="text"
          placeholder="Description (optional)"
          value={description}
          onFocus={() => {
            if (!token) onRequireAuth();
          }}
          onChange={(e) => setDescription(e.target.value)}
        />
        <button onClick={addTask} disabled={loading}>
          {loading ? 'Adding...' : 'Add Task'}
        </button>
      </div>
    </div>
  );

  const renderTaskList = () => (
    <div className="board">
      {!token ? (
        <div className="empty-state">
          <p style={{ marginBottom: '12px' }}>
            Welcome to <strong>WorkSphere AI</strong>! Sign up or log in to generate 15–30 day AI study & project plans, break down tasks, and save your progress.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/register" className="btn-primary" style={{ textDecoration: 'none' }}>Create Free Account</Link>
            <Link to="/login" className="btn-nav-outline-dark">Sign In</Link>
          </div>
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="empty-state">
          {tasks.length === 0 ? '🎉 No tasks yet! Use the AI Plan Generator or add your first task.' : `No ${filter} tasks`}
        </div>
      ) : (
        visibleTasks.map((task: Task) => {
          const childSubtasks = subtasksByParent[task.id] || [];
          const scoreTier = getScoreTier(task.priority_score);
          return (
            <div key={task.id} className="task-card">
              <div className="task-header">
                <h4>{task.title}</h4>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  {scoreTier && (
                    <span className={`pill pill-score-${scoreTier.cls}`}>
                      {scoreTier.label} · {task.priority_score}/100
                    </span>
                  )}
                  <span className={`pill pill-priority-${task.priority}`}>{task.priority}</span>
                  <span className="status-badge" style={{ backgroundColor: statusColors[task.status] }}>
                    {task.status.replace('-', ' ')}
                  </span>
                </div>
              </div>
              {task.description && <p className="task-desc">{task.description}</p>}
              {task.priority_reason && (
                <p className="priority-reason">🎯 {task.priority_reason}</p>
              )}
              {task.blocked_by_titles && task.blocked_by_titles.length > 0 && (
                <p className="ai-warning-text">🔒 Blocked by: {task.blocked_by_titles.join(', ')}</p>
              )}
              {(task.category || task.estimated_minutes || task.due_date) && (
                <p className="task-meta">
                  {task.category ? `📁 ${task.category}` : ''}
                  {task.category && task.estimated_minutes ? ' · ' : ''}
                  {task.estimated_minutes ? `⏱ ${task.estimated_minutes} min` : ''}
                  {(task.category || task.estimated_minutes) && task.due_date ? ' · ' : ''}
                  {task.due_date ? `📅 Due ${String(task.due_date).slice(0, 10)}` : ''}
                </p>
              )}
              <div className="task-actions">
                {task.status !== 'done' && (
                  <button onClick={() => updateTask(task.id, { status: task.status === 'todo' ? 'in-progress' : 'done' })}>
                    {task.status === 'todo' ? '▶ Start' : '✅ Complete'}
                  </button>
                )}
                <button onClick={() => onEditTask(task)}>✏️ Edit</button>
                {task.status !== 'done' && (
                  <button onClick={() => onBreakdownTask(task)} disabled={breakingDownId === task.id}>
                    {breakingDownId === task.id ? 'Breaking down...' : '⚡ Break Down'}
                  </button>
                )}
                <button className="delete-btn" onClick={() => deleteTask(task.id)}>🗑 Delete</button>
              </div>

              {childSubtasks.length > 0 && (
                <div className="subtasks-list">
                  <div className="subtask-progress-row">
                    <span>
                      Subtasks: {childSubtasks.filter((s: Task) => s.status === 'done').length}/{childSubtasks.length} completed
                    </span>
                    <div className="sidebar-progress-track" style={{ flex: 1, maxWidth: '180px' }}>
                      <div
                        className="sidebar-progress-fill"
                        style={{
                          width: `${Math.round((childSubtasks.filter((s: Task) => s.status === 'done').length / childSubtasks.length) * 100)}%`
                        }}
                      />
                    </div>
                  </div>
                  {childSubtasks.map((sub: Task) => (
                    <div key={sub.id} className="subtask-item">
                      <div className="task-header">
                        <span style={{ fontWeight: 600, fontSize: '14px' }}>{sub.title}</span>
                        <span className="status-badge" style={{ backgroundColor: statusColors[sub.status] }}>
                          {sub.status.replace('-', ' ')}
                        </span>
                      </div>
                      {sub.description && <p style={{ fontSize: '13px', color: '#52525b', margin: '4px 0' }}>{sub.description}</p>}
                      {sub.completion_criteria && (
                        <p style={{ fontSize: '12px', color: '#71717a', marginBottom: '6px' }}>Done when: {sub.completion_criteria}</p>
                      )}
                      <div className="task-actions">
                        {sub.status !== 'done' && (
                          <button onClick={() => updateTask(sub.id, { status: sub.status === 'todo' ? 'in-progress' : 'done' })}>
                            {sub.status === 'todo' ? '▶ Start' : '✅ Complete'}
                          </button>
                        )}
                        <button className="delete-btn" onClick={() => deleteTask(sub.id)}>🗑 Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  return (
    <div className="app-shell" data-theme={theme}>
      <Toaster position="top-right" />
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        isOpen={sidebarOpen}
        onOpen={() => setSidebarOpen(true)}
        onClose={() => setSidebarOpen(false)}
        token={token}
        user={user}
        taskCount={tasks.length}
        doneCount={doneCount}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-toggle"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              ☰
            </button>
            <div>
              <h2>{SECTION_TITLES[activeSection]}</h2>
              <span className="topbar-subtitle">WorkSphere AI · {token ? 'Live Sync Active' : 'Public Preview'}</span>
            </div>
          </div>

          <div className="header-buttons">
            <span className="ai-status-pill">
              <span className="ai-status-dot" />
              AI Ready
            </span>
            <button
              type="button"
              className="btn-nav-outline-dark"
              onClick={() => setCommandOpen(true)}
              title="Open Quick Command Palette (Ctrl+K)"
            >
              ⌘K Quick Jump
            </button>
            {token ? (
              <>
                <span className="user-name-dark">👋 {user?.username || 'User'}</span>
                <button
                  className="btn-nav-outline-dark"
                  onClick={() => {
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');
                    window.location.href = '/';
                  }}
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-nav-outline-dark">Login</Link>
                <Link to="/register" className="btn-primary" style={{ textDecoration: 'none' }}>Register</Link>
              </>
            )}
          </div>
        </header>

        <main className="main-content">
          {activeSection === 'overview' && (
            <>
              <div className="ai-briefing-hero">
                <div className="ai-briefing-content">
                  <span className="ai-briefing-tag">✨ AI Daily Briefing</span>
                  <h3>
                    {token
                      ? `${timeGreeting}, ${user?.username || 'User'}! (${completionRate}% completed)`
                      : `${timeGreeting}! Welcome to WorkSphere AI`}
                  </h3>
                  {token ? (
                    <>
                      <p style={{ marginBottom: '6px' }}>
                        <strong>📌 Today&apos;s Focus:</strong>{' '}
                        {todayFocus.length > 0
                          ? `You should work on ${todayFocus.map((t: Task) => `"${t.title}"`).join(', ')}.`
                          : 'All caught up! Add a new goal or task to start.'}
                      </p>
                      <p>
                        <strong>⏳ Remaining to Finish:</strong>{' '}
                        {pendingList.length > 0
                          ? `${pendingList.length} pending task(s) (${inProgressCount} in progress, ${todoCount} to do).`
                          : '0 tasks left—great work!'}
                        {predictiveBriefing?.forecastMessage ? ` ${predictiveBriefing.forecastMessage}` : ''}
                      </p>
                    </>
                  ) : (
                    <p>
                      Sign in to see your personalized daily focus, track what&apos;s left to finish, and generate 15–30 day AI plans.
                    </p>
                  )}
                </div>
                <div className="ai-briefing-actions">
                  <button type="button" className="btn-primary" onClick={onRunAutonomous} disabled={runningAutonomous}>
                    {runningAutonomous ? '⚡ Running Cycle...' : '⚡ Run Autonomous AI'}
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setActiveSection('ai-generator')}>
                    ✨ New AI Plan
                  </button>
                </div>
              </div>

              <div className="stats-grid">
                <div className="stat-card stat-accent-violet">
                  <span className="stat-label">📋 Total Tasks</span>
                  <span className="stat-value">{tasks.length}</span>
                  <span className="stat-sub">{completionRate}% overall completion</span>
                </div>
                <div className="stat-card stat-accent-amber">
                  <span className="stat-label">📝 To Do</span>
                  <span className="stat-value">{todoCount}</span>
                  <span className="stat-sub">Ready to start</span>
                </div>
                <div className="stat-card stat-accent-indigo">
                  <span className="stat-label">⚡ In Progress</span>
                  <span className="stat-value">{inProgressCount}</span>
                  <span className="stat-sub">Active focus items</span>
                </div>
                <div className="stat-card stat-accent-emerald">
                  <span className="stat-label">✅ Completed</span>
                  <span className="stat-value">{doneCount}</span>
                  <span className="stat-sub">Finished milestones</span>
                </div>
              </div>

              <div className="overview-split-grid">
                <div className="overview-panel">
                  <div className="overview-panel-header">
                    <h4>📊 Project Progress</h4>
                    <button type="button" className="btn-secondary btn-small" onClick={() => setActiveSection('board')}>
                      Open Board
                    </button>
                  </div>
                  {parentProjects.length === 0 ? (
                    <p className="ai-muted-text">
                      Generate a multi-step plan or click <strong>⚡ Break Down</strong> on any task to track project progress bars here.
                    </p>
                  ) : (
                    <div className="project-progress-list">
                      {parentProjects.map((proj: any) => (
                        <div key={proj.id} className="project-progress-item">
                          <div className="project-progress-top">
                            <span>{proj.title}</span>
                            <strong>{proj.doneSubs}/{proj.totalSubs} ({proj.pct}%)</strong>
                          </div>
                          <div className="sidebar-progress-track">
                            <div className="sidebar-progress-fill" style={{ width: `${proj.pct}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="overview-panel">
                  <div className="overview-panel-header">
                    <h4>🕒 AI &amp; Activity Timeline</h4>
                    <button type="button" className="btn-secondary btn-small" onClick={() => setActiveSection('insights')}>
                      Analytics
                    </button>
                  </div>
                  {timelineItems.length === 0 ? (
                    <p className="ai-muted-text">No recent activity yet. Create a task or run an AI plan to see live events.</p>
                  ) : (
                    <div className="activity-timeline">
                      {timelineItems.map((item) => (
                        <div key={item.id} className="timeline-item">
                          <span className={`timeline-dot dot-${item.dot}`} />
                          <div>
                            <div className="timeline-title">{item.title}</div>
                            <div className="timeline-meta">{item.meta}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="container">
                {renderAddTaskCard()}
                <div className="toolbar">
                  <strong>Recent Tasks</strong>
                  <button type="button" className="btn-small" onClick={() => setActiveSection('board')}>
                    View Full Board
                  </button>
                </div>
                {renderTaskList()}
              </div>
            </>
          )}

          {activeSection === 'ai-generator' && (
            <div className="container">
              <AiTaskGenerator
                onPlanSaved={async () => {
                  await fetchTasks();
                  setActiveSection('plan-sheet');
                }}
                isAuthenticated={Boolean(token)}
                onRequireAuth={onRequireAuth}
              />
            </div>
          )}

          {activeSection === 'board' && (
            <div className="container">
              {renderAddTaskCard()}

              <div className="toolbar">
                <div className="filters">
                  <input
                    type="search"
                    placeholder="🔍 Search tasks..."
                    value={searchQuery}
                    onFocus={() => {
                      if (!token) onRequireAuth();
                    }}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="modal-input"
                    style={{ minWidth: '180px', padding: '7px 12px' }}
                  />
                  {(['all', 'todo', 'in-progress', 'done'] as const).map((f) => (
                    <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
                      {f === 'all' ? 'All' : f === 'todo' ? '📝 To Do' : f === 'in-progress' ? '⚡ In Progress' : '✅ Done'}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={boardLayout === 'kanban' ? 'btn-small' : 'btn-secondary btn-inline'}
                    onClick={() => setBoardLayout('kanban')}
                  >
                    🗂 Kanban
                  </button>
                  <button
                    type="button"
                    className={boardLayout === 'list' ? 'btn-small' : 'btn-secondary btn-inline'}
                    onClick={() => setBoardLayout('list')}
                  >
                    ☰ List
                  </button>
                  <button type="button" className="btn-small" onClick={onPrioritizeTasks} disabled={prioritizing}>
                    {prioritizing ? 'Scoring...' : '🎯 Smart Prioritize'}
                  </button>
                </div>
              </div>

              {prioritySummary && (
                <div className="priority-banner">
                  <strong>🎯 AI Focus Recommendation:</strong> {prioritySummary}
                </div>
              )}

              {boardLayout === 'kanban' && token ? (
                <KanbanBoard
                  tasks={filteredTasks}
                  onMoveTask={(id, status) => updateTask(id, { status })}
                  onEditTask={(t) => onEditTask(t)}
                  onBreakdownTask={onBreakdownTask}
                  onDeleteTask={deleteTask}
                  breakingDownId={breakingDownId}
                />
              ) : (
                renderTaskList()
              )}
            </div>
          )}

          {activeSection === 'prioritize' && (
            <div className="container">
              <div className="card">
                <h3>🎯 Intelligent Task Prioritization</h3>
                <p className="ai-muted-text" style={{ marginBottom: '12px' }}>
                  Scores every task from 0–100 using deadline urgency, importance, blocking dependencies, effort, and status.
                </p>
                <button type="button" className="btn-primary" onClick={onPrioritizeTasks} disabled={prioritizing}>
                  {prioritizing ? 'Calculating Scores...' : '🎯 Run Smart Prioritization'}
                </button>
              </div>
              {prioritySummary && (
                <div className="priority-banner">
                  <strong>🎯 AI Focus Recommendation:</strong> {prioritySummary}
                </div>
              )}
              {renderTaskList()}
            </div>
          )}

          {activeSection === 'schedule' && (
            <div className="container">
              <SmartSchedule
                isAuthenticated={Boolean(token)}
                onRequireAuth={onRequireAuth}
              />
            </div>
          )}

          {activeSection === 'assistant' && (
            <div className="container">
              <AiAssistant
                isAuthenticated={Boolean(token)}
                onRequireAuth={onRequireAuth}
              />
            </div>
          )}

          {activeSection === 'twin' && (
            <div className="container">
              <ProductivityTwin
                isAuthenticated={Boolean(token)}
                onRequireAuth={onRequireAuth}
              />
            </div>
          )}

          {activeSection === 'insights' && (
            <div className="container">
              <InsightsDashboard
                isAuthenticated={Boolean(token)}
                onRequireAuth={onRequireAuth}
              />
            </div>
          )}

          {activeSection === 'risks' && (
            <div className="container">
              <DeadlineRiskRadar
                isAuthenticated={Boolean(token)}
                onRequireAuth={onRequireAuth}
              />
            </div>
          )}

          {activeSection === 'plan-sheet' && (
            <div className="container">
              <PlanSheet
                tasks={tasks}
                onUpdateStatus={(id, status) => updateTask(id, { status })}
                onTasksUpdated={fetchTasks}
                isAuthenticated={Boolean(token)}
                onRequireAuth={onRequireAuth}
              />
            </div>
          )}

          {activeSection === 'admin' && (
            <div className="container">
              <AdminDashboard
                isAuthenticated={Boolean(token)}
                onRequireAuth={onRequireAuth}
              />
            </div>
          )}

          {activeSection === 'about' && (
            <div className="container">
              <AboutProject onNavigate={(sec) => setActiveSection(sec)} />
            </div>
          )}
        </main>
      </div>
      <CommandPalette
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        onSelectSection={setActiveSection}
        onToggleTheme={toggleTheme}
        onPrioritizeTasks={onPrioritizeTasks}
        onRunAutonomous={onRunAutonomous}
        onQuickAddTask={onQuickAddTask}
      />
    </div>
  );
}

function AppContent() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [filter, setFilter] = useState<'all' | 'todo' | 'in-progress' | 'done'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [prioritizing, setPrioritizing] = useState(false);
  const [prioritySummary, setPrioritySummary] = useState<string | null>(null);
  const [runningAutonomous, setRunningAutonomous] = useState(false);
  const [autonomousReport, setAutonomousReport] = useState<any>(null);
  const [predictiveBriefing, setPredictiveBriefing] = useState<any>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [breakingDownId, setBreakingDownId] = useState<number | null>(null);
  const [breakdownDraft, setBreakdownDraft] = useState<{
    parentTask: { id: number; title: string };
    subtasks: BreakdownSubtask[];
  } | null>(null);

  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');

  const requireAuth = useCallback(() => {
    toast('Please log in to continue.', { icon: '🔒' });
    navigate('/login');
  }, [navigate]);

  const fetchTasks = useCallback(async () => {
    try {
      const data = await api.getTasks();
      if (Array.isArray(data)) setTasks(data);
    } catch (err) {
      toast.error('Unable to load tasks');
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    fetchTasks();
    api.getPredictiveBriefing().then(setPredictiveBriefing).catch(() => {});

    const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:5000';
    const socket = io(apiUrl, { auth: { token } });
    socket.on('tasks-updated', (updatedTasks: Task[]) => {
      if (Array.isArray(updatedTasks)) {
        setTasks(updatedTasks);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [token, fetchTasks]);

  const addTask = async () => {
    if (!token) {
      requireAuth();
      return;
    }
    if (!title.trim()) {
      toast.error('Please enter a task title.');
      return;
    }
    setLoading(true);
    const toastId = toast.loading('Creating task...');
    try {
      const newTask = await api.createTask({ title: title.trim(), description: description.trim() });
      setTasks((prev) => [newTask, ...prev]);
      setTitle('');
      setDescription('');
      toast.success('Task created successfully!', { id: toastId });
    } catch (err) {
      toast.error('Failed to create task', { id: toastId });
    } finally {
      setLoading(false);
    }
  };

  const updateTask = async (id: number, updates: Partial<Task>) => {
    if (!token) {
      requireAuth();
      return;
    }
    const toastId = toast.loading('Updating task...');
    try {
      const updatedTask = await api.updateTask(id, updates);
      setTasks((prev) => prev.map((t) => (t.id === id ? updatedTask : t)));
      toast.success('Task updated!', { id: toastId });
      if (Array.isArray(updatedTask.automationEvents) && updatedTask.automationEvents.length > 0) {
        updatedTask.automationEvents.forEach((ev: any) => {
          toast.success(`🔓 Workflow Automation: "${ev.title}" is now unblocked!`);
        });
        fetchTasks();
      }
    } catch (err) {
      toast.error('Failed to update task', { id: toastId });
    }
  };

  const deleteTask = async (id: number) => {
    if (!token) {
      requireAuth();
      return;
    }
    const toastId = toast.loading('Deleting task...');
    try {
      await api.deleteTask(id);
      setTasks((prev) => prev.filter((t) => t.id !== id && t.parent_task_id !== id));
      toast.success('Task deleted!', { id: toastId });
    } catch (err) {
      toast.error('Failed to delete task', { id: toastId });
    }
  };

  const handleBreakdownTask = async (task: Task) => {
    if (!token) {
      requireAuth();
      return;
    }
    setBreakingDownId(task.id);
    const toastId = toast.loading(`Breaking down "${task.title}"...`);
    try {
      const data = await api.breakdownTask(task.id);
      setBreakdownDraft({
        parentTask: { id: task.id, title: task.title },
        subtasks: data.subtasks
      });
      toast.success('Subtasks ready for review!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Failed to break down task', { id: toastId });
    } finally {
      setBreakingDownId(null);
    }
  };

  const handlePrioritizeTasks = async () => {
    if (!token) {
      requireAuth();
      return;
    }
    setPrioritizing(true);
    const toastId = toast.loading('Scoring and prioritizing your tasks...');
    try {
      const data = await api.prioritizeTasks();
      if (Array.isArray(data.tasks)) {
        setTasks(data.tasks);
      }
      setPrioritySummary(data.aiSummary || null);
      toast.success('Tasks prioritized!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Failed to prioritize tasks', { id: toastId });
    } finally {
      setPrioritizing(false);
    }
  };

  const handleRunAutonomous = async () => {
    if (!token) {
      requireAuth();
      return;
    }
    setRunningAutonomous(true);
    const toastId = toast.loading('Running Autonomous AI Cycle (Prioritize → Replan → Schedule)...');
    try {
      const report = await api.runAutonomousCycle(4, '09:00');
      setAutonomousReport(report);
      if (Array.isArray(report.tasks)) setTasks(report.tasks);
      api.getPredictiveBriefing().then(setPredictiveBriefing).catch(() => {});
      toast.success('Autonomous AI cycle complete!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Autonomous AI cycle failed', { id: toastId });
    } finally {
      setRunningAutonomous(false);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    const matchesStatus = filter === 'all' || t.status === filter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.title.toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      (t.category || '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });
  const statusColors = { todo: '#d97706', 'in-progress': '#0284c7', done: '#16a34a' };

  const dashboardElement = (
    <TaskDashboard
      token={token}
      user={user}
      tasks={tasks}
      title={title}
      setTitle={setTitle}
      description={description}
      setDescription={setDescription}
      fetchTasks={fetchTasks}
      addTask={addTask}
      updateTask={updateTask}
      deleteTask={deleteTask}
      onEditTask={(t: Task) => setEditingTask(t)}
      onBreakdownTask={handleBreakdownTask}
      breakingDownId={breakingDownId}
      onPrioritizeTasks={handlePrioritizeTasks}
      prioritizing={prioritizing}
      prioritySummary={prioritySummary}
      onRunAutonomous={handleRunAutonomous}
      runningAutonomous={runningAutonomous}
      autonomousReport={autonomousReport}
      predictiveBriefing={predictiveBriefing}
      onQuickAddTask={async (taskTitle: string) => {
        if (!token) {
          requireAuth();
          return;
        }
        try {
          const created = await api.createTask({ title: taskTitle });
          setTasks((prev) => [created, ...prev]);
          toast.success(`Created "${taskTitle}"`);
        } catch {
          toast.error('Failed to create task');
        }
      }}
      searchQuery={searchQuery}
      setSearchQuery={setSearchQuery}
      filter={filter}
      setFilter={setFilter}
      loading={loading}
      filteredTasks={filteredTasks}
      statusColors={statusColors}
      onRequireAuth={requireAuth}
    />
  );

  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/dashboard" element={dashboardElement} />
        <Route path="/" element={dashboardElement} />
      </Routes>
      {breakdownDraft && (
        <TaskBreakdownModal
          parentTask={breakdownDraft.parentTask}
          initialSubtasks={breakdownDraft.subtasks}
          onClose={() => setBreakdownDraft(null)}
          onSaved={fetchTasks}
        />
      )}
      {editingTask && (
        <EditTaskModal
          task={editingTask}
          onSave={updateTask}
          onClose={() => setEditingTask(null)}
        />
      )}
    </>
  );
}

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}

export default App;
