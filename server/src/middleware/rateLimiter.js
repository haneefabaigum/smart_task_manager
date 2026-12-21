const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const DB_ONLY_AI_PATHS = new Set([
  '/save-generated-tasks',
  '/save-breakdown',
  '/save-schedule',
  '/apply-replan',
  '/feedback'
]);

const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === 'GET' || DB_ONLY_AI_PATHS.has(req.path),
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip)),
  message: {
    error: 'Too many AI requests. Please wait a few minutes before trying again.'
  }
});

module.exports = { aiRateLimiter };
