import React from 'react';

interface PlanTask {
  id: number;
  title: string;
  description?: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  category?: string | null;
  estimated_minutes?: number | null;
  start_date?: string | null;
  due_date?: string | null;
}

interface PlanSheetProps {
  tasks: PlanTask[];
  onUpdateStatus: (id: number, status: 'todo' | 'in-progress' | 'done') => void;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

const formatDateOnly = (dateStr?: string | null) => {
  if (!dateStr) return null;
  return String(dateStr).slice(0, 10);
};

export default function PlanSheet({
  tasks,
  onUpdateStatus,
  isAuthenticated,
  onRequireAuth
}: PlanSheetProps) {
  if (!isAuthenticated) {
    return (
      <div className="plan-sheet-empty">
        <h4>📅 30-Day Plan Sheet</h4>
        <p>Create a free account to generate, edit, and store up to 30 days of AI-powered plans and track daily progress.</p>
        <button type="button" className="btn-primary" onClick={onRequireAuth}>
          Register to Start Your 30-Day Plan
        </button>
      </div>
    );
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const windowEnd = new Date(today);
  windowEnd.setDate(windowEnd.getDate() + 30);

  const scheduled = tasks
    .filter((t) => t.due_date || t.start_date)
    .sort((a, b) => {
      const da = formatDateOnly(a.due_date || a.start_date) || '';
      const db = formatDateOnly(b.due_date || b.start_date) || '';
      return da.localeCompare(db);
    });

  const unscheduled = tasks.filter((t) => !t.due_date && !t.start_date);

  if (tasks.length === 0) {
    return (
      <div className="plan-sheet-empty">
        <h4>📅 Your 30-Day Plan Sheet is Empty</h4>
        <p>
          Try asking WorkSphere AI above: <em>"Create a 15-day plan for my Amazon SDE interview, 3 hours daily"</em>.
        </p>
      </div>
    );
  }

  const getDayLabel = (dateStr?: string | null) => {
    const clean = formatDateOnly(dateStr);
    if (!clean) return 'Unscheduled';
    const d = new Date(`${clean}T00:00:00`);
    const diffDays = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return `Today (${clean})`;
    if (diffDays > 0 && diffDays <= 30) return `Day ${diffDays + 1} (${clean})`;
    if (diffDays < 0) return `Past (${clean})`;
    return clean;
  };

  const renderRow = (task: PlanTask) => {
    const dateLabel = getDayLabel(task.due_date || task.start_date);
    return (
      <tr key={task.id}>
        <td className="sheet-date">{dateLabel}</td>
        <td>
          <div className="sheet-title">{task.title}</div>
          {task.description && <div className="sheet-desc">{task.description}</div>}
        </td>
        <td><span className="pill pill-muted">{task.category || 'General'}</span></td>
        <td><span className={`pill pill-priority-${task.priority}`}>{task.priority}</span></td>
        <td>{task.estimated_minutes ? `${task.estimated_minutes}m` : '—'}</td>
        <td><span className={`pill pill-status-${task.status}`}>{task.status.replace('-', ' ')}</span></td>
        <td>
          {task.status !== 'done' ? (
            <button
              type="button"
              className="btn-small"
              onClick={() => onUpdateStatus(task.id, task.status === 'todo' ? 'in-progress' : 'done')}
            >
              {task.status === 'todo' ? 'Start' : 'Done'}
            </button>
          ) : (
            <span className="sheet-done">✓ Completed</span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <div className="plan-sheet-wrapper">
      <div className="plan-sheet-header">
        <div>
          <h4>📅 30-Day Plan Sheet</h4>
          <p>
            Window: {today.toISOString().slice(0, 10)} → {windowEnd.toISOString().slice(0, 10)} · {scheduled.length} scheduled, {unscheduled.length} unscheduled
          </p>
        </div>
      </div>

      <div className="table-scroll">
        <table className="plan-table">
          <thead>
            <tr>
              <th>Day / Date</th>
              <th>Task</th>
              <th>Category</th>
              <th>Priority</th>
              <th>Est. Time</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {scheduled.map(renderRow)}
            {unscheduled.map(renderRow)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
