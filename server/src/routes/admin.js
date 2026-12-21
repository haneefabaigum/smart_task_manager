const express = require('express');
const pool = require('../config/database');
const authenticate = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');
const { recordAuditLog } = require('../services/audit.service');
const { getEvaluationMetrics } = require('../services/telemetry.service');

const router = express.Router();

router.use(authenticate);

// GET /api/admin/overview - Platform-wide metrics, users list, and AI usage logs
router.get('/overview', requirePermission('admin:read'), async (req, res) => {
  try {
    const [totalsRes, usersRes, aiLogsRes] = await Promise.all([
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM users) AS total_users,
          (SELECT COUNT(*)::int FROM tasks) AS total_tasks,
          (SELECT COUNT(*)::int FROM tasks WHERE status = 'done') AS completed_tasks,
          (SELECT COUNT(*)::int FROM ai_usage_logs) AS total_ai_requests,
          (SELECT COALESCE(SUM(total_tokens), 0)::int FROM ai_usage_logs) AS total_ai_tokens
      `),
      pool.query(`
        SELECT u.id, u.username, u.email, COALESCE(u.role, 'user') AS role,
               COUNT(t.id)::int AS task_count
        FROM users u
        LEFT JOIN tasks t ON t.user_id = u.id
        GROUP BY u.id, u.username, u.email, u.role
        ORDER BY u.id ASC
      `),
      pool.query(`
        SELECT l.id, l.endpoint, l.provider, l.model, l.total_tokens, l.created_at, u.username
        FROM ai_usage_logs l
        LEFT JOIN users u ON u.id = l.user_id
        ORDER BY l.created_at DESC
        LIMIT 20
      `)
    ]);

    res.json({
      totals: totalsRes.rows[0],
      users: usersRes.rows,
      recentAiLogs: aiLogsRes.rows
    });
  } catch (err) {
    console.error('[Admin Overview Error]:', err.message);
    res.status(500).json({ error: 'Failed to load admin overview' });
  }
});

// PATCH /api/admin/users/:id/role - Promote or demote user role
router.patch('/users/:id/role', requirePermission('users:manage'), async (req, res) => {
  try {
    const targetId = parseInt(req.params.id, 10);
    const role = req.body?.role;

    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Role must be "user" or "admin"' });
    }
    if (targetId === req.user.id && role !== 'admin') {
      return res.status(400).json({ error: 'You cannot remove your own admin role' });
    }

    const updated = await pool.query(
      'UPDATE users SET role = $1 WHERE id = $2 RETURNING id, username, email, role',
      [role, targetId]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await recordAuditLog({
      userId: req.user.id,
      action: 'user.role_updated',
      resource: 'users',
      ipAddress: req.ip,
      metadata: { targetId, newRole: role }
    });

    res.json({ user: updated.rows[0] });
  } catch (err) {
    console.error('[Admin Role Update Error]:', err.message);
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

// GET /api/admin/evaluation-metrics - 8-dimension system evaluation metrics
router.get('/evaluation-metrics', requirePermission('admin:read'), async (req, res) => {
  try {
    const report = await getEvaluationMetrics();
    res.json(report);
  } catch (err) {
    console.error('[Evaluation Metrics Error]:', err.message);
    res.status(500).json({ error: 'Failed to compute evaluation metrics' });
  }
});

module.exports = router;
