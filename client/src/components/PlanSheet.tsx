import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import { api } from '../services/api';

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

interface ReplanProposal {
  taskId: number;
  title: string;
  priority: string;
  oldDueDate: string;
  newDueDate: string;
  reason: string;
}

interface PlanSheetProps {
  tasks: PlanTask[];
  onUpdateStatus: (id: number, status: 'todo' | 'in-progress' | 'done') => void;
  onTasksUpdated?: () => Promise<void>;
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
  onTasksUpdated,
  isAuthenticated,
  onRequireAuth
}: PlanSheetProps) {
  const [replanning, setReplanning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [proposals, setProposals] = useState<ReplanProposal[]>([]);
  const [replanSummary, setReplanSummary] = useState<string | null>(null);

  const handleAutoReplan = async () => {
    setReplanning(true);
    const toastId = toast.loading('Analyzing overdue tasks for auto-replanning...');
    try {
      const res = await api.proposeAutoReplan();
      setProposals(res.proposals || []);
      setReplanSummary(res.summary || null);
      if ((res.proposals || []).length === 0) {
        toast.success('No overdue tasks—schedule is on track!', { id: toastId });
      } else {
        toast.success(`Proposed new dates for ${res.proposals.length} overdue task(s).`, { id: toastId });
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to auto-replan', { id: toastId });
    } finally {
      setReplanning(false);
    }
  };

  const handleApplyReplan = async () => {
    if (proposals.length === 0) return;
    setApplying(true);
    const toastId = toast.loading('Applying replan...');
    try {
      const res = await api.applyAutoReplan(
        proposals.map((p) => ({ taskId: p.taskId, newDueDate: p.newDueDate }))
      );
      if (onTasksUpdated) await onTasksUpdated();
      setProposals([]);
      setReplanSummary(null);
      toast.success(res.message || 'Replan applied!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Failed to apply replan', { id: toastId });
    } finally {
      setApplying(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Day/Date', 'Title', 'Category', 'Priority', 'EstMinutes', 'Status'];
    const rows = tasks.map((t) => [
      formatDateOnly(t.due_date || t.start_date) || 'Unscheduled',
      `"${String(t.title || '').replace(/"/g, '""')}"`,
      `"${String(t.category || 'General').replace(/"/g, '""')}"`,
      t.priority,
      t.estimated_minutes ?? '',
      t.status
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'worksphere-30-day-plan.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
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
      <div className="plan-sheet-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h4>📅 30-Day Plan Sheet</h4>
          <p>
            Window: {today.toISOString().slice(0, 10)} → {windowEnd.toISOString().slice(0, 10)} · {scheduled.length} scheduled, {unscheduled.length} unscheduled
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn-small" onClick={handleAutoReplan} disabled={replanning || applying}>
            {replanning ? 'Replanning...' : '🔄 AI Auto-Replan Overdue'}
          </button>
          <button type="button" className="btn-secondary btn-small" onClick={handleExportCsv}>
            ⬇ Export CSV
          </button>
        </div>
      </div>

      {proposals.length > 0 && (
        <div className="ai-review-box" style={{ marginBottom: '18px' }}>
          <div className="ai-review-header">
            <h4>🔄 Proposed Auto-Replan</h4>
            <span className="ai-review-count">{proposals.length} task(s)</span>
          </div>
          {replanSummary && <p className="ai-muted-text" style={{ marginBottom: '10px' }}>{replanSummary}</p>}
          <div className="ai-subtasks-list">
            {proposals.map((p, idx) => (
              <div key={p.taskId} className="ai-subtask-card">
                <div className="ai-subtask-row">
                  <strong style={{ flex: 1 }}>{p.title}</strong>
                  <span className="ai-muted-text">Was: {p.oldDueDate}</span>
                  <input
                    type="date"
                    value={p.newDueDate}
                    onChange={(e) =>
                      setProposals((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, newDueDate: e.target.value } : item))
                      )
                    }
                    className="modal-input"
                  />
                  <button
                    type="button"
                    className="delete-btn btn-inline"
                    onClick={() => setProposals((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Skip
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="ai-review-actions">
            <button type="button" className="btn-primary" onClick={handleApplyReplan} disabled={applying}>
              {applying ? 'Applying...' : 'Apply Replan'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setProposals([]);
                setReplanSummary(null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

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
