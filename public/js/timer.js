/**
 * public/js/timer.js
 * ---------------------------------------------------------------------------
 * Pure timer math — no DOM, no network. Used by play.js in the browser
 * and require()d by Jest for unit testing.
 *
 * Exports (both as window.MedPrep.timer and module.exports):
 *   formatSeconds(totalSeconds)        → "MM:SS"
 *   getRemainingMs(endsAt, now)        → non-negative milliseconds
 *   getWarningLevel(remainingMs)       → 'normal' | 'warning' | 'danger' | 'expired'
 *
 * Warning thresholds (matching the project plan):
 *   > 5 min  → 'normal'
 *   <= 5 min → 'warning'  (amber)
 *   <= 1 min → 'danger'   (red)
 *   <= 0     → 'expired'
 * ---------------------------------------------------------------------------
 */

(function (root) {
  'use strict';

  /**
   * Format a total number of seconds as "M:SS" or "MM:SS".
   * Negative values clamp to "0:00".
   *
   * @param {number} totalSeconds
   * @returns {string}
   */
  function formatSeconds(totalSeconds) {
    var s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return mins + ':' + String(secs).padStart(2, '0');
  }

  /**
   * Milliseconds between `now` and `endsAt`. Clamps to 0 when past.
   * Accepts either epoch-millisecond numbers or ISO strings.
   *
   * @param {number|string|Date} endsAt
   * @param {number|string|Date} now
   * @returns {number}
   */
  function getRemainingMs(endsAt, now) {
    var endTs = toTs(endsAt);
    var nowTs = toTs(now);
    return Math.max(0, endTs - nowTs);
  }

  function toTs(value) {
    if (typeof value === 'number') return value;
    if (value instanceof Date) return value.getTime();
    return new Date(value).getTime();
  }

  /**
   * Classify remaining time into a warning level.
   *
   * @param {number} remainingMs
   * @returns {'normal'|'warning'|'danger'|'expired'}
   */
  function getWarningLevel(remainingMs) {
    if (remainingMs <= 0) return 'expired';
    if (remainingMs <= 60 * 1000) return 'danger';
    if (remainingMs <= 5 * 60 * 1000) return 'warning';
    return 'normal';
  }

  var api = {
    formatSeconds: formatSeconds,
    getRemainingMs: getRemainingMs,
    getWarningLevel: getWarningLevel,
  };

  // Node / Jest — enables `const timer = require('../public/js/timer.js')`
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  // Browser — attaches to window.MedPrep.timer
  if (root) {
    root.MedPrep = root.MedPrep || {};
    root.MedPrep.timer = api;
  }
})(typeof window !== 'undefined' ? window : global);
