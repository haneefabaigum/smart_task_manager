import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { api } from '../services/api';

interface AdminDashboardProps {
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

export default function AdminDashboard({ isAuthenticated, onRequireAuth }: AdminDashboardProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [evalMetrics, setEvalMetrics] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setForbidden(false);
    try {
      const res = await api.getAdminOverview();
      setData(res);
      api.getDeveloperKeys().then((k) => setApiKeys(k.keys || [])).catch(() => {});
      api.getEvaluationMetrics().then((m) => setEvalMetrics(m.metrics || [])).catch(() => {});
    } catch (err: any) {
      if (err.status === 403) {
        setForbidden(true);
      } else {
        toast.error(err.message || 'Unable to load admin panel');
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (!isAuthenticated) {
    return (
      <div className="plan-sheet-empty">
        <h4>🛡️ Admin Control Panel</h4>
        <p>Please sign in with an administrator account to view platform metrics and manage users.</p>
        <button type="button" className="btn-primary" onClick={onRequireAuth}>
          Go to Login
        </button>
      </div>
    );
  }

  if (loading && !data && !forbidden) {
    return <div className="board"><div className="empty-state">Loading admin overview...</div></div>;
  }

  if (forbidden) {
    return (
      <div className="plan-sheet-empty">
        <h4>🚫 Access Denied</h4>
        <p>
          You do not have administrator permissions to access the Admin Control Panel.
          Please contact your workspace administrator if you need access.
        </p>
      </div>
    );
  }

  if (!data) return null;

  const handleToggleRole = async (userId: number, currentRole: string) => {
    const nextRole = currentRole === 'admin' ? 'user' : 'admin';
    try {
      await api.updateUserRole(userId, nextRole);
      toast.success(`Updated user role to ${nextRole}`);
      loadOverview();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update role');
    }
  };

  return (
    <div>
      <div className="toolbar">
        <div>
          <strong>🛡️ Admin Control Panel</strong>
          <p className="ai-muted-text">Platform-wide user management, task volume, and AI token usage.</p>
        </div>
        <button type="button" className="btn-small" onClick={loadOverview} disabled={loading}>
          {loading ? 'Refreshing...' : '↻ Refresh'}
        </button>
      </div>

      <div className="board">
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Total Users</span>
            <span className="stat-value">{data.totals.total_users}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Total Tasks</span>
            <span className="stat-value">{data.totals.total_tasks}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Completed Tasks</span>
            <span className="stat-value">{data.totals.completed_tasks}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">AI Requests / Tokens</span>
            <span className="stat-value">{data.totals.total_ai_requests} / {data.totals.total_ai_tokens}</span>
          </div>
        </div>

        <h4 style={{ marginBottom: '10px' }}>👥 Registered Users</h4>
        <div className="table-scroll" style={{ marginBottom: '24px' }}>
          <table className="plan-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Username</th>
                <th>Email</th>
                <th>Role</th>
                <th>Tasks</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((u: any) => (
                <tr key={u.id}>
                  <td>#{u.id}</td>
                  <td>{u.username}</td>
                  <td>{u.email}</td>
                  <td>
                    <span className={`pill ${u.role === 'admin' ? 'pill-score-critical' : 'pill-muted'}`}>
                      {u.role}
                    </span>
                  </td>
                  <td>{u.task_count}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-small"
                      onClick={() => handleToggleRole(u.id, u.role)}
                    >
                      {u.role === 'admin' ? 'Demote to User' : 'Make Admin'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h4 style={{ marginBottom: '10px' }}>🤖 Recent AI Usage Logs</h4>
        <div className="table-scroll">
          <table className="plan-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Endpoint</th>
                <th>Provider / Model</th>
                <th>Tokens</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {data.recentAiLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: '#94a3b8' }}>No AI usage recorded yet.</td>
                </tr>
              ) : (
                data.recentAiLogs.map((log: any) => (
                  <tr key={log.id}>
                    <td>{log.username || 'User'}</td>
                    <td>{log.endpoint}</td>
                    <td>{log.provider || '—'} / {log.model || '—'}</td>
                    <td>{log.total_tokens ?? '—'}</td>
                    <td>{String(log.created_at).slice(0, 19).replace('T', ' ')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <h4 style={{ marginTop: '24px', marginBottom: '10px' }}>📈 System Evaluation Metrics</h4>
        <div className="about-grid" style={{ marginBottom: '24px' }}>
          {evalMetrics.map((m) => (
            <div key={m.metric} className="about-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <strong>{m.metric}</strong>
                <span className="pill pill-status-in-progress">{m.value}</span>
              </div>
              <p style={{ marginBottom: 0 }}>{m.detail}</p>
            </div>
          ))}
        </div>

        <h4 style={{ marginTop: '24px', marginBottom: '10px' }}>🔑 Developer API Keys (`/api/v1/tasks`)</h4>
        <div className="ai-subtask-row" style={{ marginBottom: '10px' }}>
          <input
            type="text"
            placeholder="Key name (e.g., CI Script)"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            className="modal-input"
            style={{ flex: 1 }}
          />
          <button
            type="button"
            className="btn-small"
            onClick={async () => {
              if (newKeyName.trim().length < 2) return;
              try {
                const res = await api.createDeveloperKey(newKeyName.trim());
                setCreatedRawKey(res.apiKey);
                setApiKeys((prev) => [res.keyMeta, ...prev]);
                setNewKeyName('');
                toast.success('API key created! Copy it now.');
              } catch (err: any) {
                toast.error(err.message || 'Failed to create key');
              }
            }}
          >
            Generate API Key
          </button>
        </div>
        {createdRawKey && (
          <div className="priority-banner" style={{ marginBottom: '10px', borderRadius: '8px' }}>
            <strong>Copy your key now (shown once):</strong> <code>{createdRawKey}</code>
          </div>
        )}
        <div className="table-scroll">
          <table className="plan-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Prefix</th>
                <th>Last Used</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {apiKeys.length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', color: '#94a3b8' }}>No developer API keys created.</td></tr>
              ) : (
                apiKeys.map((k) => (
                  <tr key={k.id}>
                    <td>{k.name}</td>
                    <td><code>{k.key_prefix}...</code></td>
                    <td>{k.last_used_at ? String(k.last_used_at).slice(0, 19).replace('T', ' ') : 'Never'}</td>
                    <td>
                      <button
                        type="button"
                        className="delete-btn btn-small"
                        onClick={async () => {
                          await api.revokeDeveloperKey(k.id);
                          setApiKeys((prev) => prev.filter((item) => item.id !== k.id));
                          toast.success('API key revoked');
                        }}
                      >
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
