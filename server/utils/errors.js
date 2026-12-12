import { logEvent } from './logger.js';

export class AppError extends Error {
  constructor(message, statusCode = 400, code = 'BAD_REQUEST', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || (err.name === 'ValidationError' ? 400 : err.name === 'CastError' ? 400 : 500);
  const code = err.code || (statusCode === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  const message =
    statusCode === 500 && process.env.NODE_ENV === 'production'
      ? 'An unexpected server error occurred.'
      : err.message || 'Request failed';

  logEvent(statusCode >= 500 ? 'error' : 'warn', message, {
    correlationId: req.correlationId,
    path: req.originalUrl,
    method: req.method,
    statusCode,
    code,
  });

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      details: err.details || undefined,
    },
    correlationId: req.correlationId,
  });
}
