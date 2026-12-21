const pool = require('../config/database');

const ROLE_PERMISSIONS = {
  admin: ['tasks:read', 'tasks:write', 'ai:use', 'admin:read', 'users:manage', 'apikeys:manage'],
  manager: ['tasks:read', 'tasks:write', 'ai:use', 'admin:read', 'apikeys:manage'],
  user: ['tasks:read', 'tasks:write', 'ai:use', 'apikeys:manage']
};

function hasPermission(role, permission) {
  const perms = ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.user;
  return perms.includes(permission);
}

function requirePermission(permission) {
  return async (req, res, next) => {
    try {
      const result = await pool.query('SELECT role FROM users WHERE id = $1', [req.user.id]);
      const role = result.rows[0]?.role || 'user';
      req.user.role = role;
      if (!hasPermission(role, permission)) {
        return res.status(403).json({ error: `Missing required permission: ${permission}` });
      }
      next();
    } catch (err) {
      return res.status(500).json({ error: 'Permission check failed' });
    }
  };
}

module.exports = {
  ROLE_PERMISSIONS,
  hasPermission,
  requirePermission
};
