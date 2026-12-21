import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { api } from '../services/api';

interface ProductivityTwinProps {
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

export default function ProductivityTwin({ isAuthenticated, onRequireAuth }: ProductivityTwinProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadTwin = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const res = await api.getProductivityTwin();
      setData(res);
    } catch (err: any) {
      toast.error(err.message || 'Unable to load Productivity Twin');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadTwin();
  }, [loadTwin]);

  if (!isAuthenticated) {
    return (
      <div className="plan-sheet-empty">
        <h4>🧬 AI Productivity Twin</h4>
        <p>Sign in to unlock your personalized work twin—learning your peak focus windows, velocity, and category strengths.</p>
        <button type="button" className="btn-primary" onClick={onRequireAuth}>
          Go to Login
        </button>
      </div>
    );
  }

  if (loading && !data) {
    return <div className="board"><div className="empty-state">Syncing your Productivity Twin...</div></div>;
  }

  if (!data) return null;

  const { profile, twinInsight } = data;

  return (
    <div>
      <div className="toolbar">
        <div>
          <strong>🧬 Your AI Productivity Twin</strong>
          <p className="ai-muted-text">Personalized behavioral model built from your completed task history.</p>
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
