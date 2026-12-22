/**
 * middleware/adminAuth.js
 * ---------------------------------------------------------------------------
 * Requires an X-Admin-Key header matching env.adminKey.
 * Temporary protection until full authentication exists.
 * ---------------------------------------------------------------------------
 */

const env = require('../config/env');
const ApiError = require('../utils/ApiError');

function adminAuth(req, _res, next) {
  if (!env.adminKey) {
    return next(ApiError.badRequest('Admin key is not configured.', 'ADMIN_DISABLED'));
  }

  const provided = req.get('X-Admin-Key') || '';
  if (provided !== env.adminKey) {
    return next(new ApiError(401, 'UNAUTHORIZED', 'Valid X-Admin-Key header is required.'));
  }

  return next();
}

module.exports = adminAuth;
