const crypto = require('crypto');
const pool = require('../config/database');

async function apiKeyAuth(req, res, next) {
  const rawKey = req.headers['x-api-key'];
  if (!rawKey || typeof rawKey !== 'string') {
    return res.status(401).json({ error: 'Missing x-api-key header' });
  }

  try {
    const keyHash = crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
    const result = await pool.query(
      'SELECT id, user_id FROM api_keys WHERE key_hash = $1',
      [keyHash]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid API key' });
    }

    const keyRow = result.rows[0];
    req.user = { id: keyRow.user_id, authType: 'api_key' };

    await pool.query('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = $1', [keyRow.id]);
    next();
  } catch (err) {
    return res.status(500).json({ error: 'API key verification failed' });
  }
}

module.exports = apiKeyAuth;
