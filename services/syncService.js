/**
 * services/syncService.js
 * ---------------------------------------------------------------------------
 * Merges client progress snapshots into ClientProgress documents.
 *
 * Merge semantics:
 *   sessions   → union by sessionId; prefer newer submittedAt
 *   mistakes   → union by questionId; timesWrong = max, lastWrongAt = max
 *   bookmarks  → union, deduplicated
 *   preferences → field-by-field; incoming wins when provided
 *
 * Enforces hard caps: 200 sessions, 500 mistakes, 500 bookmarks.
 * ---------------------------------------------------------------------------
 */

const ClientProgress = require('../models/ClientProgress');
const ApiError = require('../utils/ApiError');

const LIMITS = ClientProgress.LIMITS;

function dateOrNull(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function mergeSessions(existing = [], incoming = []) {
  const byId = new Map();

  for (const s of existing) {
    if (s && s.sessionId) byId.set(s.sessionId, s);
  }

  for (const s of incoming) {
    if (!s || !s.sessionId) continue;
    const prev = byId.get(s.sessionId);
    if (!prev) {
      byId.set(s.sessionId, s);
      continue;
    }

    const prevAt = dateOrNull(prev.submittedAt)?.getTime() || 0;
    const newAt = dateOrNull(s.submittedAt)?.getTime() || 0;
    if (newAt > prevAt) {
      byId.set(s.sessionId, { ...prev, ...s });
    }
  }

  const merged = [...byId.values()].sort((a, b) => {
    const aAt = dateOrNull(a.submittedAt)?.getTime() || 0;
    const bAt = dateOrNull(b.submittedAt)?.getTime() || 0;
    return bAt - aAt;
  });

  return merged.slice(0, LIMITS.MAX_SESSIONS);
}

function mergeMistakes(existing = [], incoming = []) {
  const byId = new Map();

  for (const m of existing) {
    if (m && m.questionId) byId.set(m.questionId, m);
  }

  for (const m of incoming) {
    if (!m || !m.questionId) continue;
    const prev = byId.get(m.questionId);
    if (!prev) {
      byId.set(m.questionId, m);
      continue;
    }

    const prevAt = dateOrNull(prev.lastWrongAt)?.getTime() || 0;
    const newAt = dateOrNull(m.lastWrongAt)?.getTime() || 0;

    byId.set(m.questionId, {
      questionId: m.questionId,
      timesWrong: Math.max(prev.timesWrong || 0, m.timesWrong || 0),
      lastWrongAt: newAt >= prevAt ? m.lastWrongAt || prev.lastWrongAt : prev.lastWrongAt,
      lastSelected: m.lastSelected || prev.lastSelected || '',
      stem: m.stem || prev.stem || '',
      correctOption: m.correctOption || prev.correctOption || '',
      explanation: m.explanation || prev.explanation || '',
      subjectName: m.subjectName || prev.subjectName || '',
      subjectSlug: m.subjectSlug || prev.subjectSlug || '',
      topicName: m.topicName || prev.topicName || '',
      topicSlug: m.topicSlug || prev.topicSlug || '',
    });
  }

  const merged = [...byId.values()].sort((a, b) => {
    const aAt = dateOrNull(a.lastWrongAt)?.getTime() || 0;
    const bAt = dateOrNull(b.lastWrongAt)?.getTime() || 0;
    return bAt - aAt;
  });

  return merged.slice(0, LIMITS.MAX_MISTAKES);
}

function mergeBookmarks(existing = [], incoming = []) {
  const set = new Set();
  for (const id of existing) if (typeof id === 'string' && id) set.add(id);
  for (const id of incoming) if (typeof id === 'string' && id) set.add(id);
  return [...set].slice(0, LIMITS.MAX_BOOKMARKS);
}

function mergePreferences(existing = {}, incoming = {}) {
  const merged = { ...existing };
  for (const [key, value] of Object.entries(incoming || {})) {
    if (value !== undefined && value !== null) merged[key] = value;
  }
  return merged;
}

/**
 * POST /api/offline/sync
 */
async function mergeProgress({ anonymousId, snapshot = {} }) {
  if (!anonymousId || !/^[a-zA-Z0-9_-]{8,128}$/.test(anonymousId)) {
    throw ApiError.badRequest('Invalid X-Anonymous-Id header.', 'INVALID_ANONYMOUS_ID');
  }

  const existing = await ClientProgress.findOne({ anonymousId });

  const mergedSessions = mergeSessions(existing?.sessions || [], snapshot.sessions || []);
  const mergedMistakes = mergeMistakes(existing?.mistakes || [], snapshot.mistakes || []);
  const mergedBookmarks = mergeBookmarks(existing?.bookmarks || [], snapshot.bookmarks || []);
  const mergedPreferences = mergePreferences(
    existing?.preferences?.toObject ? existing.preferences.toObject() : existing?.preferences || {},
    snapshot.preferences || {}
  );

  const update = {
    sessions: mergedSessions,
    mistakes: mergedMistakes,
    bookmarks: mergedBookmarks,
    preferences: mergedPreferences,
    lastSyncedAt: new Date(),
    lastBundleVersion: snapshot.bundleVersion || existing?.lastBundleVersion || '',
  };

  const doc = await ClientProgress.findOneAndUpdate(
    { anonymousId },
    { $set: update, $setOnInsert: { anonymousId } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  return doc;
}

/**
 * GET /api/offline/sync
 */
async function getProgress({ anonymousId }) {
  if (!anonymousId || !/^[a-zA-Z0-9_-]{8,128}$/.test(anonymousId)) {
    throw ApiError.badRequest('Invalid X-Anonymous-Id header.', 'INVALID_ANONYMOUS_ID');
  }

  const doc = await ClientProgress.findOne({ anonymousId }).lean();
  if (!doc) {
    // Return an empty skeleton instead of 404 — simpler for the client
    return {
      anonymousId,
      lastSyncedAt: null,
      lastBundleVersion: '',
      sessions: [],
      mistakes: [],
      bookmarks: [],
      preferences: {},
      exists: false,
    };
  }
  return { ...doc, exists: true };
}

module.exports = {
  mergeProgress,
  getProgress,
  // Exported for testing
  mergeSessions,
  mergeMistakes,
  mergeBookmarks,
  mergePreferences,
};
