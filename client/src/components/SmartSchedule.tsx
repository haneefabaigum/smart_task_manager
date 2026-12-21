import React, { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { api, ScheduleBlock } from '../services/api';
import { buildGoogleCalendarUrl, downloadScheduleIcs } from '../utils/calendarExport';

interface SmartScheduleProps {
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

const getTomorrowIso = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

export default function SmartSchedule({ isAuthenticated, onRequireAuth }: SmartScheduleProps) {
  const [scheduleDate, setScheduleDate] = useState(getTomorrowIso());
  const [availableHours, setAvailableHours] = useState(4);
  const [startTime, setStartTime] = useState('09:00');
  const [instruction, setInstruction] = useState('');
  const [blocks, setBlocks] = useState<ScheduleBlock[]>([]);
  const [source, setSource] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .getSchedule(scheduleDate)
      .then((res) => {
        if (res.schedule?.blocks) {
          setBlocks(res.schedule.blocks);
          setSource('saved');
        } else {
          setBlocks([]);
          setSource(null);
        }
      })
      .catch(() => {});
  }, [isAuthenticated, scheduleDate]);

  const handleGenerate = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setLoading(true);
    const toastId = toast.loading('Building conflict-free daily schedule...');
    try {
      const res = await api.generateSchedule({
        scheduleDate,
        availableHours,
        startTime,
        instruction
      });
      setBlocks(res.blocks || []);
      setSource(res.source || null);
      if ((res.blocks || []).length === 0) {
        toast('No pending tasks to schedule.', { id: toastId, icon: 'ℹ️' });
      } else {
        toast.success('Schedule ready! Edit blocks if needed, then save.', { id: toastId });
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate schedule', { id: toastId });
    } finally {
      setLoading(false);
    }
  };

  const updateBlock = (index: number, patch: Partial<ScheduleBlock>) => {
    setBlocks((prev) => prev.map((b, idx) => (idx === index ? { ...b, ...patch } : b)));
  };

  const removeBlock = (index: number) => {
    setBlocks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (blocks.length === 0) {
      toast.error('Generate or keep at least one block before saving.');
      return;
    }
    setSaving(true);
    const toastId = toast.loading('Saving schedule...');
    try {
      const res = await api.saveSchedule(scheduleDate, blocks);
      setSource('saved');
      toast.success(res.message || 'Schedule saved!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Failed to save schedule', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="card add-task">
        <h3>🕒 AI Smart Daily Scheduler</h3>
        <p className="ai-muted-text" style={{ marginBottom: '12px' }}>
          Generates a non-overlapping schedule with breaks from your pending tasks, priorities, deadlines, and dependencies.
        </p>

        <div className="ai-meta-row">
          <div style={{ flex: 1, minWidth: '140px' }}>
            <label className="field-label">Date</label>
            <input
              type="date"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
            />
          </div>
          <div style={{ width: '130px' }}>
            <label className="field-label">Start Time</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
          <div style={{ width: '130px' }}>
            <label className="field-label">Available Hours</label>
            <input
              type="number"
              min={0.5}
              max={16}
              step={0.5}
              value={availableHours}
              onChange={(e) => setAvailableHours(Number(e.target.value) || 1)}
            />
          </div>
        </div>

        <input
          type="text"
          placeholder="Optional note (e.g., Prioritize Amazon interview DSA tasks first)"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
        />

        <button type="button" onClick={handleGenerate} disabled={loading || saving}>
          {loading ? 'Generating Schedule...' : '🕒 Generate Smart Schedule'}
        </button>
      </div>

      <div className="board">
        {blocks.length === 0 ? (
          <div className="empty-state">
            No schedule blocks yet for {scheduleDate}. Choose your available hours above and click <strong>Generate Smart Schedule</strong>.
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <strong>Proposed Timeline ({scheduleDate})</strong>
              {source && <span className="pill pill-muted">Mode: {source}</span>}
            </div>

            <div className="ai-subtasks-list">
              {blocks.map((block, idx) => (
                <div key={idx} className="ai-subtask-card">
                  <div className="ai-subtask-row">
                    <input
                      type="time"
                      value={block.startTime}
                      onChange={(e) => updateBlock(idx, { startTime: e.target.value })}
                      className="modal-input"
                    />
                    <span className="ai-muted-text">→</span>
                    <input
                      type="time"
                      value={block.endTime}
                      onChange={(e) => updateBlock(idx, { endTime: e.target.value })}
                      className="modal-input"
                    />
                    <input
                      type="text"
                      value={block.title}
                      onChange={(e) => updateBlock(idx, { title: e.target.value })}
                      className="modal-input"
                      style={{ flex: 1, minWidth: '160px' }}
                    />
                    <span className={`pill ${block.type === 'break' ? 'pill-muted' : 'pill-status-in-progress'}`}>
                      {block.type}
                    </span>
                    {block.type === 'task' && (
                      <a
                        href={buildGoogleCalendarUrl({
                          title: block.title,
                          description: block.reason,
                          date: scheduleDate,
                          startTime: block.startTime,
                          endTime: block.endTime
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary btn-small"
                        style={{ textDecoration: 'none' }}
                        title="Add to Google Calendar"
                      >
                        📅 GCal
                      </a>
                    )}
                    <button
                      type="button"
                      className="delete-btn btn-inline"
                      onClick={() => removeBlock(idx)}
                    >
                      Remove
                    </button>
                  </div>
                  {block.reason && (
                    <p className="ai-muted-text" style={{ marginTop: '6px' }}>{block.reason}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="ai-review-actions">
              <button type="button" className="btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : 'Save Schedule'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => downloadScheduleIcs(scheduleDate, blocks)}
              >
                ⬇ Export .ics (Google / Outlook)
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
