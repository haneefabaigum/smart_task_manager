const pool = require('../config/database');

async function requireAdmin(req, res, next) {
  try {
    const result = await pool.query('SELECT role FROM users WHERE id = $1', [req.user.id]);
    if (result.rows.length === 0 || result.rows[0].role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    req.user.role = 'admin';
    next();
  } catch (err) {
    console.error('[Admin Auth Error]:', err.message);
    return res.status(500).json({ error: 'Failed to verify admin permissions' });
  }
}

module.exports = requireAdmin;
