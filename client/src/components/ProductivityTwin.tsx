import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { api } from '../services/api';

interface ProductivityTwinProps {
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

export default function ProductivityTwin({ isAuthenticated, onRequireAuth }: ProductivityTwinProps) {
  const [data, setData] = useState<any>(null);
  const [chief, setChief] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const [dailyHours, setDailyHours] = useState(3);
  const [targetDays, setTargetDays] = useState(14);
  const [simulation, setSimulation] = useState<any>(null);
  const [simulating, setSimulating] = useState(false);

  const loadTwin = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [twinRes, chiefRes] = await Promise.all([
        api.getProductivityTwin(),
        api.getChiefOfStaff()
      ]);
      setData(twinRes);
      setChief(chiefRes);
    } catch (err: any) {
      toast.error(err.message || 'Unable to load Productivity Twin');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadTwin();
  }, [loadTwin]);

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const res = await api.simulateGoal(dailyHours, targetDays);
      setSimulation(res);
    } catch (err: any) {
      toast.error(err.message || 'Simulation failed');
    } finally {
      setSimulating(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="plan-sheet-empty">
        <h4>🧬 AI Productivity Twin & Chief of Staff</h4>
        <p>Sign in to unlock your personalized work twin, Digital Project Twins, and Goal Achievement Simulator.</p>
        <button type="button" className="btn-primary" onClick={onRequireAuth}>
          Go to Login
        </button>
      </div>
    );
  }

  if (loading && !data) {
    return <div className="board"><div className="empty-state">Syncing your Digital Twin & Chief of Staff...</div></div>;
  }

  if (!data) return null;

  const { profile, twinInsight } = data;

  return (
    <div>
      <div className="toolbar">
        <div>
          <strong>🧬 Digital Twin, Chief of Staff & Goal Simulator</strong>
          <p className="ai-muted-text">Behavioral twin, project-level twins, and what-if capacity simulation.</p>
        </div>
        <button type="button" className="btn-small" onClick={loadTwin} disabled={loading}>
          {loading ? 'Syncing...' : '↻ Sync Twin'}
        </button>
      </div>

      {twinInsight && (
        <div className="priority-banner">
          <strong>🧬 Twin Coaching:</strong> {twinInsight}
        </div>
      )}

      <div className="board">
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Peak Day</span>
            <span className="stat-value" style={{ fontSize: '20px' }}>{profile.peakDay || '—'}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Peak Window</span>
            <span className="stat-value" style={{ fontSize: '16px' }}>{profile.peakTimeWindow || '—'}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">7-Day Velocity</span>
            <span className="stat-value">{profile.weeklyVelocity}/day</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Est. Calibration</span>
            <span className="stat-value" style={{ fontSize: '20px' }}>
              {profile.estimationRatio ? `${profile.estimationRatio}×` : `${profile.calibrationSamples}/3`}
            </span>
          </div>
        </div>

        {chief && (
          <div className="ai-review-box" style={{ marginBottom: '20px', marginTop: 0 }}>
            <div className="ai-review-header">
              <h4>👔 AI Digital Chief of Staff</h4>
              <span className="ai-muted-text">{chief.executiveSummary}</span>
            </div>
            <ul className="about-list" style={{ marginBottom: '12px' }}>
              {(chief.topDecisions || []).map((d: string, i: number) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
            {chief.projectTwins && chief.projectTwins.length > 0 && (
              <>
                <strong style={{ fontSize: '13px', display: 'block', marginBottom: '8px' }}>Digital Project Twins</strong>
                <div className="about-grid" style={{ marginBottom: 0 }}>
                  {chief.projectTwins.map((proj: any) => (
                    <div key={proj.id} className="ai-subtask-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <strong>{proj.title}</strong>
                        <span className="pill pill-muted">{proj.progressPct}%</span>
                      </div>
                      <p className="ai-muted-text">
                        {proj.subtaskDone}/{proj.subtaskTotal} subtasks · {proj.remainingHours}h remaining
                        {proj.dueDate ? ` · Due ${proj.dueDate}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div className="ai-review-box" style={{ marginBottom: '20px', marginTop: 0 }}>
          <div className="ai-review-header">
            <h4>🧪 AI Goal Achievement Simulator</h4>
            <span className="ai-muted-text">Test how daily hours & timeframe affect completion probability</span>
          </div>
          <div className="ai-subtask-row" style={{ marginBottom: '10px' }}>
            <div style={{ flex: 1, minWidth: '140px' }}>
              <label className="field-label">Daily Hours ({dailyHours}h/day)</label>
              <input
                type="number"
                min={0.5}
                max={16}
                step={0.5}
                value={dailyHours}
                onChange={(e) => setDailyHours(Number(e.target.value) || 1)}
                className="modal-input"
                style={{ width: '100%' }}
              />
            </div>
            <div style={{ flex: 1, minWidth: '140px' }}>
              <label className="field-label">Target Days ({targetDays} days)</label>
              <input
                type="number"
                min={1}
                max={90}
                value={targetDays}
                onChange={(e) => setTargetDays(Number(e.target.value) || 1)}
                className="modal-input"
                style={{ width: '100%' }}
              />
            </div>
            <button type="button" className="btn-primary" onClick={handleSimulate} disabled={simulating} style={{ alignSelf: 'flex-end' }}>
              {simulating ? 'Simulating...' : 'Run Simulation'}
            </button>
          </div>
          {simulation && (
            <div className="ai-subtask-card">
              <p style={{ marginBottom: '6px' }}>
                <strong>Success Probability:</strong> {simulation.successProbability}% ·{' '}
                <strong>Stress Level:</strong> {simulation.stressLevel} ·{' '}
                <strong>Projected Finish:</strong> {simulation.projectedFinishDate || '—'} ({simulation.projectedDaysNeeded ?? 0} days)
              </p>
              <p className="ai-muted-text">{simulation.recommendation}</p>
            </div>
          )}
        </div>

        <h4 style={{ marginBottom: '10px' }}>📁 Category Mastery & Backlog</h4>
        {profile.categories.length === 0 ? (
          <div className="empty-state">No task categories recorded yet.</div>
        ) : (
          <div className="about-grid">
            {profile.categories.map((c: any) => (
              <div key={c.category} className="about-card">
                <h4>{c.category}</h4>
                <p style={{ marginBottom: 0 }}>
                  ✅ {c.done_count} completed · ⏳ {c.pending_count} pending
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
