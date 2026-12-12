import { createCorrelationId, logEvent, recordLatency } from '../utils/logger.js';

export function correlationMiddleware(req, res, next) {
  const correlationId = req.headers['x-correlation-id'] || createCorrelationId();
  req.correlationId = String(correlationId);
  res.setHeader('x-correlation-id', req.correlationId);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    if (req.originalUrl.startsWith('/api/') && !req.originalUrl.includes('/ai/concierge')) {
      recordLatency('api', durationMs);
    }
    if (req.originalUrl.startsWith('/api/') && req.originalUrl !== '/api/health') {
      logEvent('info', 'HTTP request completed', {
        correlationId: req.correlationId,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      });
    }
  });

  next();
}
