const express = require('express');
const crypto = require('crypto');
const pool = require('../config/database');
const authenticate = require('../middleware/auth');
const apiKeyAuth = require('../middleware/apiKeyAuth');
const { recordAuditLog } = require('../services/audit.service');

const keyManagementRouter = express.Router();
keyManagementRouter.use(authenticate);

keyManagementRouter.get('/keys', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, key_prefix, last_used_at, created_at
       FROM api_keys
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );
    res.json({ keys: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list API keys' });
  }
});

keyManagementRouter.post('/keys', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ error: 'Key name must be 2–80 characters' });
  }

  try {
    const rawKey = `ws_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = rawKey.slice(0, 16);
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    const result = await pool.query(
      `INSERT INTO api_keys (user_id, name, key_prefix, key_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, key_prefix, created_at`,
      [req.user.id, name, keyPrefix, keyHash]
    );

    await recordAuditLog({
      userId: req.user.id,
      action: 'api_key.created',
      resource: 'api_keys',
      ipAddress: req.ip,
      metadata: { name, keyPrefix }
    });

    res.status(201).json({
      apiKey: rawKey,
      keyMeta: result.rows[0]
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create API key' });
  }
});

keyManagementRouter.delete('/keys/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const result = await pool.query(
      'DELETE FROM api_keys WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'API key not found' });
    }
    await recordAuditLog({
      userId: req.user.id,
      action: 'api_key.revoked',
      resource: 'api_keys',
      ipAddress: req.ip,
      metadata: { keyId: id }
    });
    res.json({ deletedId: id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to revoke API key' });
  }
});

// Outbound Webhook Subscriptions (Cross-Application AI Automation)
keyManagementRouter.get('/webhooks', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, name, target_url, event_type, active, created_at FROM webhooks WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ webhooks: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list webhooks' });
  }
});

keyManagementRouter.post('/webhooks', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const targetUrl = String(req.body?.targetUrl || '').trim();
  const eventType = ['task.completed'].includes(req.body?.eventType) ? req.body.eventType : 'task.completed';

  if (name.length < 2 || !/^https?:\/\/.+/i.test(targetUrl)) {
    return res.status(400).json({ error: 'Valid name and http(s) targetUrl are required' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO webhooks (user_id, name, target_url, event_type)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, target_url, event_type, active, created_at`,
      [req.user.id, name, targetUrl, eventType]
    );
    await recordAuditLog({
      userId: req.user.id,
      action: 'webhook.created',
      resource: 'webhooks',
      ipAddress: req.ip,
      metadata: { name, eventType }
    });
    res.status(201).json({ webhook: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create webhook' });
  }
});

keyManagementRouter.delete('/webhooks/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const result = await pool.query(
      'DELETE FROM webhooks WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Webhook not found' });
    }
    res.json({ deletedId: id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete webhook' });
  }
});

// Public Developer API v1 (authenticated via x-api-key)
const publicV1Router = express.Router();
publicV1Router.use(apiKeyAuth);

publicV1Router.get('/tasks', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, title, description, status, priority, category, due_date, priority_score, created_at FROM tasks WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ tasks: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

publicV1Router.post('/tasks', async (req, res) => {
  const title = String(req.body?.title || '').trim();
  if (!title) {
    return res.status(400).json({ error: 'Task title is required' });
  }
  const description = String(req.body?.description || '').trim();
  const priority = ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : 'medium';

  try {
    const result = await pool.query(
      `INSERT INTO tasks (title, description, status, priority, user_id)
       VALUES ($1, $2, 'todo', $3, $4)
       RETURNING id, title, description, status, priority, created_at`,
      [title, description, priority, req.user.id]
    );
    res.status(201).json({ task: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create task' });
  }
});

module.exports = {
  keyManagementRouter,
  publicV1Router
};
