/**
 * utils/ApiError.js
 * ---------------------------------------------------------------------------
 * Small error class with an HTTP status and a machine-readable code. The
 * error middleware already maps these to the standard JSON error shape.
 * ---------------------------------------------------------------------------
 */

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, code = 'BAD_REQUEST') {
    return new ApiError(400, code, message);
  }

  static notFound(message, code = 'NOT_FOUND') {
    return new ApiError(404, code, message);
  }
}

module.exports = ApiError;
