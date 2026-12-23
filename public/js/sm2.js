/**
 * public/js/sm2.js
 * ---------------------------------------------------------------------------
 * SM-2 spaced repetition algorithm. Pure functions — no DOM, no network.
 *
 * Quality ratings (Anki-style, 4 buttons):
 *   1 = Again  → failed, reset
 *   3 = Hard   → passed, difficulty
 *   4 = Good   → passed, default
 *   5 = Easy   → passed, easy
 *
 * Formula (SuperMemo SM-2):
 *   EF' = EF + (0.1 - (5-q) * (0.08 + (5-q) * 0.02))
 *   if EF' < 1.3 → EF' = 1.3
 *
 *   if q < 3:
 *     n = 0, I = 1 day (review tomorrow)
 *   else:
 *     n = n + 1
 *     I = 1 (n=1) | 6 (n=2) | round(I_prev * EF') (n≥3)
 *
 * Dual-export: window.MedPrep.sm2 AND module.exports.
 * ---------------------------------------------------------------------------
 */

(function (root) {
  'use strict';

  var QUALITY = {
    AGAIN: 1,
    HARD: 3,
    GOOD: 4,
    EASY: 5,
  };

  var DAY_MS = 24 * 60 * 60 * 1000;

  /**
   * Create a fresh state for a card that has never been reviewed.
   * New cards are due immediately.
   */
  function newCardState(cardId) {
    return {
      cardId: String(cardId),
      repetitions: 0,
      interval: 0,
      easeFactor: 2.5,
      dueAt: new Date().toISOString(),
      lastReviewedAt: null,
      totalReviews: 0,
      correctReviews: 0,
    };
  }

  /**
   * Apply an SM-2 rating and return the new state.
   * Does not mutate the input state.
   *
   * @param {object} state — existing card state (or null for a new card)
   * @param {number} quality — 1, 3, 4, or 5
   * @returns {object} new state
   */
  function rate(state, quality) {
    var now = new Date();
    var q = Math.max(1, Math.min(5, Number(quality) || 1));
    var isPass = q >= 3;

    var prev = state || newCardState('unknown');
    var easeFactor = prev.easeFactor || 2.5;
    var repetitions = prev.repetitions || 0;
    var interval = prev.interval || 0;

    // Update ease factor
    easeFactor = easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    if (easeFactor < 1.3) easeFactor = 1.3;

    if (!isPass) {
      repetitions = 0;
      interval = 1;
    } else {
      repetitions = repetitions + 1;
      if (repetitions === 1) {
        interval = 1;
      } else if (repetitions === 2) {
        interval = 6;
      } else {
        interval = Math.max(1, Math.round(interval * easeFactor));
      }
    }

    var dueAt = new Date(now.getTime() + interval * DAY_MS);

    return {
      cardId: prev.cardId || 'unknown',
      repetitions: repetitions,
      interval: interval,
      easeFactor: Math.round(easeFactor * 100) / 100,
      dueAt: dueAt.toISOString(),
      lastReviewedAt: now.toISOString(),
      totalReviews: (prev.totalReviews || 0) + 1,
      correctReviews: (prev.correctReviews || 0) + (isPass ? 1 : 0),
    };
  }

  /**
   * Is the card due for review at `now`?
   * Cards without state (null) are new — due immediately.
   */
  function isDue(state, now) {
    if (!state || !state.dueAt) return true;
    var ts = typeof now === 'number' ? now : new Date(now || Date.now()).getTime();
    return new Date(state.dueAt).getTime() <= ts;
  }

  /**
   * Human-readable interval label for a given state.
   * Examples: "due now", "in 2h", "in 3 days", "overdue 1 day"
   */
  function describeInterval(state, now) {
    if (!state || !state.dueAt) return 'due now';
    var nowMs = typeof now === 'number' ? now : new Date(now || Date.now()).getTime();
    var dueMs = new Date(state.dueAt).getTime();
    var diff = dueMs - nowMs;

    if (diff <= 0) {
      var overdue = Math.abs(diff);
      if (overdue < 60 * 60 * 1000) return 'due now';
      if (overdue < DAY_MS) {
        var hoursO = Math.floor(overdue / (60 * 60 * 1000));
        return 'overdue ' + hoursO + 'h';
      }
      var daysO = Math.floor(overdue / DAY_MS);
      return 'overdue ' + daysO + ' day' + (daysO === 1 ? '' : 's');
    }

    if (diff < 60 * 60 * 1000) {
      var mins = Math.ceil(diff / (60 * 1000));
      return 'in ' + mins + 'm';
    }
    if (diff < DAY_MS) {
      var hours = Math.ceil(diff / (60 * 60 * 1000));
      return 'in ' + hours + 'h';
    }
    var days = Math.round(diff / DAY_MS);
    return 'in ' + days + ' day' + (days === 1 ? '' : 's');
  }

  var api = {
    QUALITY: QUALITY,
    DAY_MS: DAY_MS,
    newCardState: newCardState,
    rate: rate,
    isDue: isDue,
    describeInterval: describeInterval,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.MedPrep = root.MedPrep || {};
    root.MedPrep.sm2 = api;
  }
})(typeof window !== 'undefined' ? window : global);
