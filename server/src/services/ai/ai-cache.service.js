const pool = require('../../config/database');

const cacheStore = new Map();

function getCached(key) {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cacheStore.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value, ttlMs = 60 * 1000) {
  cacheStore.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function invalidateUserCache(userId) {
  const prefix = `user:${userId}:`;
  for (const key of cacheStore.keys()) {
    if (key.startsWith(prefix)) {
      cacheStore.delete(key);
    }
  }
}

async function checkDailyAiBudget(userId, maxDailyRequests = 60) {
  try {
    const res = await pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM ai_usage_logs
       WHERE user_id = $1 AND created_at >= CURRENT_DATE`,
      [userId]
    );
    const used = res.rows[0]?.cnt || 0;
    return {
      allowed: used < maxDailyRequests,
      used,
      limit: maxDailyRequests
    };
  } catch {
    return { allowed: true, used: 0, limit: maxDailyRequests };
  }
}

module.exports = {
  getCached,
  setCached,
  invalidateUserCache,
  checkDailyAiBudget
};
