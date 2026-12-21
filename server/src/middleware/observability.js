const crypto = require('crypto');
const { recordApiLatency } = require('../services/telemetry.service');

function requestObservability(req, res, next) {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  const start = Date.now();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const durationMs = Date.now() - start;
    recordApiLatency(durationMs);
    if (process.env.NODE_ENV === 'test') return;
    console.log(
      JSON.stringify({
        ts: new Date().toISOString(),
        requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs
      })
    );
  });

  next();
}

module.exports = { requestObservability };
