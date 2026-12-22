/**
 * utils/asyncHandler.js
 * ---------------------------------------------------------------------------
 * Wraps an async route handler so rejected promises reach Express'
 * error middleware instead of causing an unhandled rejection.
 * ---------------------------------------------------------------------------
 */

function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
