const crypto = require('crypto');

function requestObservability(req, res, next) {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  const start = Date.now();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    if (process.env.NODE_ENV === 'test') return;
    const durationMs = Date.now() - start;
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
