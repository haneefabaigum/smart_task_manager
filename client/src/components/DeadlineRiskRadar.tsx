import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { api } from '../services/api';

interface DeadlineRiskRadarProps {
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

export default function DeadlineRiskRadar({ isAuthenticated, onRequireAuth }: DeadlineRiskRadarProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadRisks = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const res = await api.getDeadlineRisks();
      setData(res);
    } catch (err: any) {
      toast.error(err.message || 'Unable to analyze deadline risks');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadRisks();
  }, [loadRisks]);

  if (!isAuthenticated) {
    return (
      <div className="plan-sheet-empty">
        <h4>⚠️ Deadline Risk Radar</h4>
        <p>Create a free account to detect tasks at risk of missing deadlines based on effort, dependencies, and workload.</p>
        <button type="button" className="btn-primary" onClick={onRequireAuth}>
          Register to View Risk Radar
        </button>
      </div>
    );
  }

  if (loading && !data) {
    return <div className="board"><div className="empty-state">Analyzing deadline risks...</div></div>;
  }

  if (!data) {
    return null;
  }

  return (
    <div>
      <div className="toolbar">
        <div>
          <strong>⚠️ Deadline Risk Analysis</strong>
          <p className="ai-muted-text">
            {data.statisticalBasisAvailable
              ? `Using heuristic + historical pace (${data.historicalSampleCount} completed tasks)`
              : `Using heuristic estimates (${data.historicalSampleCount}/5 completed tasks for statistical history)`}
          </p>
        </div>
        <button type="button" className="btn-small" onClick={loadRisks} disabled={loading}>
          {loading ? 'Analyzing...' : '↻ Re-analyze Risks'}
        </button>
      </div>

      <div className="priority-banner">
        <strong>ℹ️ Note:</strong> {data.disclaimer}
      </div>

      <div className="board">
        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div className="stat-card">
            <span className="stat-label">High Risk</span>
            <span className="stat-value" style={{ color: '#f87171' }}>{data.summary.high}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Medium Risk</span>
            <span className="stat-value" style={{ color: '#fbbf24' }}>{data.summary.medium}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Low Risk</span>
            <span className="stat-value" style={{ color: '#4ade80' }}>{data.summary.low}</span>
          </div>
        </div>

        {data.risks.length === 0 ? (
          <div className="empty-state">🎉 No pending tasks at risk!</div>
        ) : (
          data.risks.map((item: any) => (
            <div key={item.id} className="task-card">
              <div className="task-header">
                <h4>{item.title}</h4>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span
                    className={`pill ${
                      item.riskLevel === 'High'
                        ? 'pill-score-critical'
                        : item.riskLevel === 'Medium'
                        ? 'pill-score-medium'
                        : 'pill-priority-low'
                    }`}
                  >
                    {item.riskLevel} Risk · {item.riskScore}/100
                  </span>
                  <span className="pill pill-muted">{item.basis}</span>
                </div>
              </div>
              <p className="task-meta" style={{ marginTop: '6px' }}>
                {item.dueDate ? `📅 Due ${item.dueDate}` : 'No due date'}
                {item.estimatedMinutes ? ` · ⏱ ${item.estimatedMinutes} min` : ''}
                {` · Status: ${item.status}`}
              </p>
              <p className="task-desc" style={{ marginBottom: 0 }}>{item.reason}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
