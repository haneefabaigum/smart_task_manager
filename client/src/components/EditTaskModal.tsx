import React, { useState } from 'react';

interface EditTaskModalProps {
  task: {
    id: number;
    title: string;
    description: string;
    status: 'todo' | 'in-progress' | 'done';
    priority: 'low' | 'medium' | 'high';
    category?: string | null;
    estimated_minutes?: number | null;
    due_date?: string | null;
  };
  onSave: (id: number, updates: any) => Promise<void>;
  onClose: () => void;
}

export default function EditTaskModal({ task, onSave, onClose }: EditTaskModalProps) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>(task.priority);
  const [status, setStatus] = useState<'todo' | 'in-progress' | 'done'>(task.status);
  const [category, setCategory] = useState(task.category || '');
  const [estimatedMinutes, setEstimatedMinutes] = useState<string>(
    task.estimated_minutes ? String(task.estimated_minutes) : ''
  );
  const [dueDate, setDueDate] = useState(task.due_date ? String(task.due_date).slice(0, 10) : '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSave(task.id, {
        title: title.trim(),
        description: description.trim(),
        priority,
        status,
        category: category.trim() || null,
        estimated_minutes: estimatedMinutes ? Number(estimatedMinutes) : null,
        due_date: dueDate || null
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-header">
          <h3>✏️ Edit Task</h3>
          <button type="button" onClick={onClose} disabled={saving} className="btn-secondary btn-inline">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="add-task">
          <label className="field-label">Title</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />

          <label className="field-label">Description</label>
          <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} />

          <div className="ai-meta-row">
            <div style={{ flex: 1, minWidth: '120px' }}>
              <label className="field-label">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                className="select-input"
                style={{ width: '100%' }}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div style={{ flex: 1, minWidth: '120px' }}>
              <label className="field-label">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'todo' | 'in-progress' | 'done')}
                className="select-input"
                style={{ width: '100%' }}
              >
                <option value="todo">To Do</option>
                <option value="in-progress">In Progress</option>
                <option value="done">Done</option>
              </select>
            </div>
          </div>

          <div className="ai-meta-row" style={{ marginTop: '8px' }}>
            <div style={{ flex: 1, minWidth: '120px' }}>
              <label className="field-label">Category</label>
              <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. DSA" />
            </div>
            <div style={{ width: '130px' }}>
              <label className="field-label">Est. Minutes</label>
              <input
                type="number"
                min={5}
                max={4800}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="60"
              />
            </div>
            <div style={{ width: '155px' }}>
              <label className="field-label">Due Date</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>

          <div className="ai-review-actions" style={{ marginTop: '14px' }}>
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button type="button" onClick={onClose} disabled={saving} className="btn-secondary">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
