/**
 * middleware/publicWriteLimiter.js
 * ---------------------------------------------------------------------------
 * Rate limiter for public write endpoints (creating subjects, topics).
 * Stricter than the general API limiter. Skipped in test mode.
 * ---------------------------------------------------------------------------
 */

const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

const publicWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many create requests. Please wait a minute and try again.',
    },
  },
});

module.exports = publicWriteLimiter;
