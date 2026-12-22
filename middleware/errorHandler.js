/**
 * middleware/errorHandler.js
 * ---------------------------------------------------------------------------
 * Centralised Express error handler. Express 5 automatically recognises this
 * as an error handler because it accepts four arguments (err, req, res, next).
 *
 * Rules:
 *   - Errors are always returned in the same JSON shape as notFoundHandler.
 *   - Stack traces are hidden when NODE_ENV=production.
 *   - Internal messages (5xx) are replaced with a generic text in production.
 *   - If headers have already been sent, the error is forwarded via next(err)
 *     so Express can terminate the connection properly.
 * ---------------------------------------------------------------------------
 */

const env = require('../config/env');

function errorHandler(err, req, res, next) {
  // If a response has already started, delegate to Express' default handler
  if (res.headersSent) {
    return next(err);
  }

  // Default classification
  let status = err.status || err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Internal server error';

  // Known Express body-parser errors
  if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Invalid JSON in request body.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body exceeds the maximum allowed size.';
  } else if (err.name === 'ValidationError') {
    // Mongoose validation errors (arrives in later phases)
    status = 400;
    code = 'VALIDATION_ERROR';
    message = err.message;
  } else if (err.name === 'CastError') {
    // Mongoose cast errors, e.g. invalid ObjectId
    status = 400;
    code = 'INVALID_ID';
    message = 'Invalid identifier supplied.';
  }

  // Logging — full stack for 5xx, short warning for 4xx
  if (status >= 500) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
  } else {
    console.warn(`[WARN] ${req.method} ${req.originalUrl}: ${message}`);
  }

  // Response body — never leak internals in production
  const body = {
    success: false,
    error: {
      code,
      message: status >= 500 && env.isProduction ? 'Internal server error' : message,
    },
  };

  // Stack traces only outside production
  if (!env.isProduction) {
    body.error.stack = err.stack;
  }

  return res.status(status).json(body);
}

module.exports = errorHandler;
