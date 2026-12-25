/**
 * public/js/achievements.js
 * ---------------------------------------------------------------------------
 * Achievement definitions + evaluation + persistence. Pure logic — no DOM
 * (except a small localStorage read/write that's guarded by typeof window).
 *
 * Dual export:
 *   window.MedPrep.achievements
 *   module.exports (for Jest)
 *
 * Data source: the dashboard payload (already fetched on /dashboard and
 * returned by /api/dashboard), plus a few local counters persisted in
 * localStorage by the pages that produce them:
 *   medprep.counts.flashcardsReviewed  — incremented by flashcards.js on rate
 *   medprep.counts.assistantQuestions  — incremented by assistant.js on ask
 *   medprep.counts.calculatorsTried    — set by calculators-page.js on any use
 *   medprep.achievementsEarned         — { [id]: timestamp }
 *
 * Badge IDs are stable — never rename. Labels/descriptions may be tuned.
 * ---------------------------------------------------------------------------
 */

(function (root) {
  'use strict';

  // ---------- Badge definitions ----------

  var BADGES = [
    {
      id: 'first_steps',
      emoji: '🎯',
      title: 'First steps',
      description: 'Complete your first quiz',
      tier: 'bronze',
      test: function (d) {
        return (d.totals.quizzes || 0) >= 1;
      },
    },
    {
      id: 'getting_serious',
      emoji: '📚',
      title: 'Getting serious',
      description: 'Complete 10 quizzes',
      tier: 'silver',
      test: function (d) {
        return (d.totals.quizzes || 0) >= 10;
      },
    },
    {
      id: 'veteran',
      emoji: '🏆',
      title: 'Veteran',
      description: 'Complete 50 quizzes',
      tier: 'gold',
      test: function (d) {
        return (d.totals.quizzes || 0) >= 50;
      },
    },
    {
      id: 'streak_starter',
      emoji: '🔥',
      title: 'Streak starter',
      description: '3-day study streak',
      tier: 'bronze',
      test: function (d) {
        return (d.streak && d.streak.longest >= 3) || false;
      },
    },
    {
      id: 'week_warrior',
      emoji: '🔥🔥',
      title: 'Week warrior',
      description: '7-day study streak',
      tier: 'silver',
      test: function (d) {
        return (d.streak && d.streak.longest >= 7) || false;
      },
    },
    {
      id: 'month_master',
      emoji: '🔥🔥🔥',
      title: 'Month master',
      description: '30-day study streak',
      tier: 'gold',
      test: function (d) {
        return (d.streak && d.streak.longest >= 30) || false;
      },
    },
    {
      id: 'perfect_score',
      emoji: '💯',
      title: 'Perfect score',
      description: 'Score 100% on any quiz',
      tier: 'silver',
      test: function (d, meta) {
        if (meta && typeof meta.latestScore === 'number' && meta.latestScore >= 100) {
          return true;
        }
        // Check recent sessions for any perfect
        if (Array.isArray(d.recent)) {
          return d.recent.some(function (s) {
            return Number(s.scorePercentage) === 100;
          });
        }
        return false;
      },
    },
    {
      id: 'scholar',
      emoji: '🎓',
      title: 'Scholar',
      description: '100 questions answered',
      tier: 'bronze',
      test: function (d) {
        return (d.totals.questions || 0) >= 100;
      },
    },
    {
      id: 'encyclopaedia',
      emoji: '🧠',
      title: 'Encyclopaedia',
      description: '500 questions answered',
      tier: 'gold',
      test: function (d) {
        return (d.totals.questions || 0) >= 500;
      },
    },
    {
      id: 'flashcard_fan',
      emoji: '📖',
      title: 'Flashcard fan',
      description: 'Review 50 flashcards',
      tier: 'silver',
      test: function (d, meta) {
        return ((meta && meta.flashcardsReviewed) || 0) >= 50;
      },
    },
    {
      id: 'curious_mind',
      emoji: '💬',
      title: 'Curious mind',
      description: 'Ask the assistant 10 questions',
      tier: 'bronze',
      test: function (d, meta) {
        return ((meta && meta.assistantQuestions) || 0) >= 10;
      },
    },
    {
      id: 'calculator_collector',
      emoji: '🧮',
      title: 'Calculator collector',
      description: 'Try all 15 clinical calculators',
      tier: 'bronze',
      test: function (d, meta) {
        return ((meta && meta.calculatorsTried) || 0) >= 15;
      },
    },
  ];

  // ---------- Local counter helpers (safe to call in Node) ----------

  function readLS(key, fallback) {
    try {
      if (typeof localStorage === 'undefined') return fallback;
      var raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      var parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (_) {
      return fallback;
    }
  }

  function writeLS(key, value) {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      /* ignore quota / privacy */
    }
  }

  function getCount(name) {
    var counts = readLS('medprep.counts', {});
    return Number(counts && counts[name]) || 0;
  }

  function incrementCount(name, delta) {
    var counts = readLS('medprep.counts', {});
    counts[name] = (Number(counts[name]) || 0) + (delta || 1);
    writeLS('medprep.counts', counts);
    return counts[name];
  }

  // ---------- Earned badges state ----------

  function getEarned() {
    return readLS('medprep.achievementsEarned', {}) || {};
  }

  function markEarned(badgeId) {
    var earned = getEarned();
    if (!earned[badgeId]) {
      earned[badgeId] = new Date().toISOString();
      writeLS('medprep.achievementsEarned', earned);
    }
    return earned;
  }

  // ---------- Evaluation ----------

  function buildMeta(overrides) {
    overrides = overrides || {};
    return {
      flashcardsReviewed:
        overrides.flashcardsReviewed !== undefined
          ? overrides.flashcardsReviewed
          : getCount('flashcardsReviewed'),
      assistantQuestions:
        overrides.assistantQuestions !== undefined
          ? overrides.assistantQuestions
          : getCount('assistantQuestions'),
      calculatorsTried:
        overrides.calculatorsTried !== undefined
          ? overrides.calculatorsTried
          : getCount('calculatorsTried'),
      latestScore: overrides.latestScore,
    };
  }

  /**
   * Evaluate all badges against the dashboard data + meta.
   * Returns { earned: [...ids], newlyEarned: [...ids], locked: [...ids] }.
   */
  function evaluate(dashboard, metaOverrides) {
    var meta = buildMeta(metaOverrides);
    var existing = getEarned();
    var earned = [];
    var locked = [];
    var newlyEarned = [];

    BADGES.forEach(function (b) {
      var passed = false;
      try {
        passed = Boolean(b.test(dashboard || {}, meta));
      } catch (err) {
        passed = false;
      }
      var already = Boolean(existing[b.id]);

      if (passed || already) {
        earned.push(b.id);
        if (passed && !already) newlyEarned.push(b.id);
      } else {
        locked.push(b.id);
      }
    });

    // Persist newly earned
    newlyEarned.forEach(markEarned);

    return { earned: earned, newlyEarned: newlyEarned, locked: locked };
  }

  /**
   * Compute progress (0–1) for a badge — used to render partial progress
   * rings in the UI. Returns { current, target } for numeric badges, or
   * null for badges without a clear numeric target.
   */
  function progressFor(badgeId, dashboard, metaOverrides) {
    var meta = buildMeta(metaOverrides);
    var d = dashboard || {};

    var map = {
      first_steps: { current: d.totals ? d.totals.quizzes || 0 : 0, target: 1 },
      getting_serious: { current: d.totals ? d.totals.quizzes || 0 : 0, target: 10 },
      veteran: { current: d.totals ? d.totals.quizzes || 0 : 0, target: 50 },
      streak_starter: { current: d.streak ? d.streak.longest || 0 : 0, target: 3 },
      week_warrior: { current: d.streak ? d.streak.longest || 0 : 0, target: 7 },
      month_master: { current: d.streak ? d.streak.longest || 0 : 0, target: 30 },
      perfect_score: null,
      scholar: { current: d.totals ? d.totals.questions || 0 : 0, target: 100 },
      encyclopaedia: { current: d.totals ? d.totals.questions || 0 : 0, target: 500 },
      flashcard_fan: { current: meta.flashcardsReviewed || 0, target: 50 },
      curious_mind: { current: meta.assistantQuestions || 0, target: 10 },
      calculator_collector: { current: meta.calculatorsTried || 0, target: 15 },
    };

    var p = map[badgeId];
    if (!p) return null;
    return {
      current: p.current,
      target: p.target,
      pct: p.target > 0 ? Math.min(1, p.current / p.target) : 0,
    };
  }

  function list() {
    return BADGES.slice();
  }

  function get(id) {
    for (var i = 0; i < BADGES.length; i++) {
      if (BADGES[i].id === id) return BADGES[i];
    }
    return null;
  }

  var api = {
    list: list,
    get: get,
    evaluate: evaluate,
    progressFor: progressFor,
    getEarned: getEarned,
    markEarned: markEarned,
    incrementCount: incrementCount,
    getCount: getCount,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.MedPrep = root.MedPrep || {};
    root.MedPrep.achievements = api;
  }
})(typeof window !== 'undefined' ? window : global);
