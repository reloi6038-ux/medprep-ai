/**
 * middleware/aiRateLimiter.js
 * ---------------------------------------------------------------------------
 * Stricter rate limit for AI endpoints. Gemini free-tier quota is shared by
 * every user of the deployment, so a separate 10/min per-IP limit protects it.
 * Skipped in test mode so the suite is not flaky.
 * ---------------------------------------------------------------------------
 */

const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.isTest,
  message: {
    success: false,
    error: {
      code: 'AI_RATE_LIMITED',
      message: 'Too many AI generation requests. Please wait a minute and try again.',
    },
  },
});

module.exports = aiRateLimiter;
