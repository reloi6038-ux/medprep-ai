/**
 * controllers/offlineController.js
 * ---------------------------------------------------------------------------
 * HTTP layer for /api/offline/*.
 *
 * All endpoints require X-Anonymous-Id (except bundle endpoints — those are
 * public read-only downloads).
 * ---------------------------------------------------------------------------
 */

const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const offlineBundleService = require('../services/offlineBundleService');
const syncService = require('../services/syncService');

function requireAnonymousId(req) {
  const id = req.get('X-Anonymous-Id');
  if (!id) {
    throw ApiError.badRequest(
      'X-Anonymous-Id header is required for sync endpoints.',
      'MISSING_ANONYMOUS_ID'
    );
  }
  return id;
}

const getBundle = asyncHandler(async (req, res) => {
  const { subject, topic, questionCount, flashcardCount, noteCount } = req.query;
  const bundle = await offlineBundleService.buildBundle({
    subject,
    topic,
    questionCount,
    flashcardCount,
    noteCount,
  });

  res.json({
    success: true,
    data: bundle,
    meta: {
      recommendedCacheTTLSeconds: 86400, // 24 hours
    },
    disclaimer:
      'Bundle contains correct answers by design (needed for offline scoring). Do not display answers until submission.',
  });
});

const getBundleMeta = asyncHandler(async (req, res) => {
  const { subject, topic } = req.query;
  const meta = await offlineBundleService.buildBundleMeta({ subject, topic });
  res.json({ success: true, data: meta });
});

const pullProgress = asyncHandler(async (req, res) => {
  const anonymousId = requireAnonymousId(req);
  const progress = await syncService.getProgress({ anonymousId });
  res.json({ success: true, data: progress });
});

const pushProgress = asyncHandler(async (req, res) => {
  const anonymousId = requireAnonymousId(req);
  const doc = await syncService.mergeProgress({
    anonymousId,
    snapshot: req.body || {},
  });

  res.json({
    success: true,
    data: {
      anonymousId: doc.anonymousId,
      lastSyncedAt: doc.lastSyncedAt,
      lastBundleVersion: doc.lastBundleVersion,
      sessions: doc.sessions.length,
      mistakes: doc.mistakes.length,
      bookmarks: doc.bookmarks.length,
      preferences: doc.preferences,
    },
  });
});

module.exports = { getBundle, getBundleMeta, pullProgress, pushProgress };
