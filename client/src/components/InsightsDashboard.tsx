import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { api } from '../services/api';

interface InsightsDashboardProps {
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

const STATUS_COLORS: Record<string, string> = {
  todo: '#f59e0b',
  'in-progress': '#38bdf8',
  done: '#34d399'
};

export default function InsightsDashboard({ isAuthenticated, onRequireAuth }: InsightsDashboardProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadInsights = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const res = await api.getProductivityInsights();
      setData(res);
    } catch (err: any) {
      toast.error(err.message || 'Unable to load productivity insights');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  if (!isAuthenticated) {
    return (
      <div className="plan-sheet-empty">
        <h4>📊 AI Productivity Insights</h4>
        <p>Create a free account to track completion rates, 7-day productivity trends, delayed categories, and AI recommendations.</p>
        <button type="button" className="btn-primary" onClick={onRequireAuth}>
          Register to View Insights
        </button>
      </div>
    );
  }

  if (loading && !data) {
    return <div className="board"><div className="empty-state">Calculating productivity metrics...</div></div>;
  }

  if (!data) {
    return null;
  }

  const { metrics, recommendation } = data;

  return (
    <div>
      <div className="toolbar">
        <div>
          <strong>📊 Productivity Analytics & AI Insights</strong>
          <p className="ai-muted-text">Numerical metrics computed directly from PostgreSQL and interpreted by AI.</p>
        </div>
        <button type="button" className="btn-small" onClick={loadInsights} disabled={loading}>
          {loading ? 'Refreshing...' : '↻ Refresh Insights'}
        </button>
      </div>

      {recommendation && (
        <div className="priority-banner" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <strong>🤖 AI Recommendation:</strong> {recommendation}
            {data.explainability && (
              <div className="ai-muted-text" style={{ marginTop: '4px' }}>
                Explainability: {data.explainability.method} · Confidence: {data.explainability.confidence}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn-secondary btn-small"
              onClick={() => api.submitAiFeedback('productivity_insights', 'helpful').then(() => toast.success('Feedback recorded!')).catch(() => {})}
            >
              👍 Helpful
            </button>
            <button
              type="button"
              className="btn-secondary btn-small"
              onClick={() => api.submitAiFeedback('productivity_insights', 'not_helpful').then(() => toast('Feedback recorded—AI will adapt!', { icon: '🧠' })).catch(() => {})}
            >
              👎
            </button>
          </div>
        </div>
      )}

      <div className="board">
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Completion Rate</span>
            <span className="stat-value">{metrics.completionPercentage}%</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Completed / Total</span>
            <span className="stat-value">{metrics.completedTasks} / {metrics.totalTasks}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Overdue Tasks</span>
            <span className="stat-value">{metrics.overdueTasks}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Focus Hours (Done / Left)</span>
            <span className="stat-value" style={{ fontSize: '20px' }}>
              {metrics.focusHours?.completed ?? 0}h / {metrics.focusHours?.pending ?? 0}h
            </span>
          </div>
        </div>

        <div className="about-grid">
          <div className="about-card">
            <h4>📈 7-Day Completion Trend</h4>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={metrics.weeklyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                  />
                  <Bar dataKey="completed" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="about-card">
            <h4>🍩 Task Status Breakdown</h4>
            {metrics.statusBreakdown.length === 0 ? (
              <p>No tasks recorded yet.</p>
            ) : (
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={metrics.statusBreakdown}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      outerRadius={78}
                      label
                    >
                      {metrics.statusBreakdown.map((entry: any, idx: number) => (
                        <Cell key={idx} fill={STATUS_COLORS[entry.status] || '#6366f1'} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {metrics.categoryPerformance && metrics.categoryPerformance.length > 0 && (
          <div className="about-card" style={{ marginBottom: '14px' }}>
            <h4>📁 Category Performance (Completed vs Pending)</h4>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={metrics.categoryPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="category" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }} />
                  <Legend />
                  <Bar dataKey="completed" stackId="a" fill="#34d399" name="Completed" />
                  <Bar dataKey="pending" stackId="a" fill="#6366f1" name="Pending" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className="about-card">
          <h4>⏳ Frequently Delayed Categories</h4>
          {metrics.delayedCategories.length === 0 ? (
            <p style={{ marginBottom: 0 }}>No overdue categories—great job staying on track!</p>
          ) : (
            <div className="roadmap-pills">
              {metrics.delayedCategories.map((c: any) => (
                <span key={c.category} className="pill pill-priority-high">
                  {c.category}: {c.overdueCount} overdue
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
