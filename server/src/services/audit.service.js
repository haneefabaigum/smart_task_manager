const pool = require('../config/database');

async function recordAuditLog({ userId = null, action, resource = null, ipAddress = null, metadata = {} }) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, resource, ip_address, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [userId, action, resource, ipAddress, JSON.stringify(metadata)]
    );
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[AuditLog] failed:', err.message);
    }
  }
}

module.exports = { recordAuditLog };
