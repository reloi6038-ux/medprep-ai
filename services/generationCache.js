/**
 * services/generationCache.js
 * ---------------------------------------------------------------------------
 * Small in-memory TTL cache for AI generation responses. Identical requests
 * within the TTL return the cached question set instead of burning Gemini
 * quota. The cache is intentionally not persisted — it resets on restart.
 * ---------------------------------------------------------------------------
 */

const DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes
const store = new Map();

function keyFor({ subject, topic, difficulty, questionType, count }) {
  return [subject, topic, difficulty, questionType, count].join('|');
}

function get(key) {
  const entry = store.get(key);
  if (!entry) return null;

  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }

  return entry.value;
}

function set(key, value, ttlMs = DEFAULT_TTL_MS) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function clear() {
  store.clear();
}

module.exports = { keyFor, get, set, clear };
