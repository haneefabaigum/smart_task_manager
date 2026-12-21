import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import { api, BreakdownSubtask } from '../services/api';

interface TaskBreakdownModalProps {
  parentTask: { id: number; title: string };
  initialSubtasks: BreakdownSubtask[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export default function TaskBreakdownModal({
  parentTask,
  initialSubtasks,
  onClose,
  onSaved
}: TaskBreakdownModalProps) {
  const [subtasks, setSubtasks] = useState<BreakdownSubtask[]>(initialSubtasks);
  const [saving, setSaving] = useState(false);

  const updateSubtask = (index: number, patch: Partial<BreakdownSubtask>) => {
    setSubtasks((prev) => prev.map((s, idx) => (idx === index ? { ...s, ...patch } : s)));
  };

  const removeSubtask = (index: number) => {
    setSubtasks((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((s) => ({
          ...s,
          dependsOnIndices: (s.dependsOnIndices || [])
            .filter((d) => d !== index)
            .map((d) => (d > index ? d - 1 : d))
        }))
    );
  };

  const handleSave = async () => {
    if (subtasks.length === 0) {
      toast.error('Keep at least one subtask to save.');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Saving subtasks...');
    try {
      const res = await api.saveBreakdown(parentTask.id, subtasks);
      await onSaved();
      toast.success(res.message || 'Subtasks saved!', { id: toastId });
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save subtasks', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h3>⚡ Breakdown: {parentTask.title}</h3>
            <p className="ai-muted-text">Review and edit subtasks before saving under this parent task.</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} className="btn-secondary btn-inline">
            ✕
          </button>
        </div>

        <div className="ai-subtasks-list" style={{ marginBottom: '18px' }}>
          {subtasks.map((sub, idx) => (
            <div key={idx} className="ai-subtask-card">
              <div className="ai-subtask-row">
                <input
                  type="text"
                  value={sub.title}
                  onChange={(e) => updateSubtask(idx, { title: e.target.value })}
                  className="modal-input"
                  style={{ flex: 1 }}
                />
                <select
                  value={sub.priority}
                  onChange={(e) => updateSubtask(idx, { priority: e.target.value as 'low' | 'medium' | 'high' })}
                  className="select-input"
                >
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                </select>
                <input
                  type="number"
                  min={5}
                  max={4800}
                  value={sub.estimatedMinutes}
                  onChange={(e) => updateSubtask(idx, { estimatedMinutes: Number(e.target.value) || 30 })}
                  className="modal-input"
                  style={{ width: '76px' }}
                  title="Estimated minutes"
                />
                <button
                  type="button"
                  onClick={() => removeSubtask(idx)}
                  className="delete-btn btn-inline"
                >
                  Remove
                </button>
              </div>
              <input
                type="text"
                value={sub.description}
                onChange={(e) => updateSubtask(idx, { description: e.target.value })}
                placeholder="Description"
                className="modal-input"
                style={{ width: '100%', marginTop: '8px', fontSize: '13px' }}
              />
              <input
                type="text"
                value={sub.completionCriteria}
                onChange={(e) => updateSubtask(idx, { completionCriteria: e.target.value })}
                placeholder="Completion criteria"
                className="modal-input"
                style={{ width: '100%', marginTop: '6px', fontSize: '12px' }}
              />
            </div>
          ))}
        </div>

        <div className="ai-review-actions">
          <button type="button" onClick={handleSave} disabled={saving} className="btn-primary" style={{ flex: 1 }}>
            {saving ? 'Saving...' : `Save ${subtasks.length} Subtask(s)`}
          </button>
          <button type="button" onClick={onClose} disabled={saving} className="btn-secondary">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
