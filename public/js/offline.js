/**
 * public/js/offline.js
 * ---------------------------------------------------------------------------
 * Online/offline detection + automatic sync of pending offline sessions.
 * Exposes `window.MedPrep.offline`.
 *
 * Behaviour:
 *   - Tracks navigator.onLine and online/offline events
 *   - On `online`, uploads pending sessions via POST /api/offline/sync
 *   - Marks sessions synced in IDB after successful upload
 *   - Dispatches `medprep:sync` custom event with { pushed, errors }
 *
 * Public API:
 *   isOnline()                     → boolean
 *   hasPending()                   → Promise<boolean>
 *   syncNow()                      → Promise<{ pushed, errors }>
 *   registerOfflineIndicator()     → void (idempotent)
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var idb = MedPrep.idb;
  var api = MedPrep.api;

  var syncing = false;

  function isOnline() {
    return typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  }

  /**
   * Build the sync payload from a pending session.
   * Matches the POST /api/offline/sync schema.
   */
  function buildSyncPayload(session) {
    var s = session;
    var results = s.results || {};
    var sessionSummary = {
      sessionId: s.sessionId,
      mode: s.mode,
      status: s.status === 'expired' ? 'expired' : 'submitted',
      subjectName: s.subject && s.subject.name ? s.subject.name : '',
      subjectSlug: s.subject && s.subject.slug ? s.subject.slug : '',
      topicName: s.topic && s.topic.name ? s.topic.name : '',
      topicSlug: s.topic && s.topic.slug ? s.topic.slug : '',
      startedAt: s.startedAt,
      submittedAt: s.submittedAt || new Date().toISOString(),
      totalQuestions: s.questions ? s.questions.length : 0,
      correct: results.correct || 0,
      incorrect: results.incorrect || 0,
      unanswered: results.unanswered || 0,
      scorePercentage: results.scorePercentage || 0,
      isOffline: true,
    };

    // Derive mistakes from the question results
    var mistakeMap = {};
    (results.questions || []).forEach(function (qr) {
      if (qr.correct) return;
      if (!qr.selected) return; // unanswered is not a "mistake"
      var existing = mistakeMap[qr.questionId];
      if (!existing) {
        mistakeMap[qr.questionId] = {
          questionId: qr.questionId,
          timesWrong: 1,
          lastWrongAt: s.submittedAt || new Date().toISOString(),
          lastSelected: qr.selected || '',
          stem: qr.stem || '',
          correctOption: qr.correctOption || '',
          explanation: qr.explanation || '',
          subjectName: qr.subject && qr.subject.name ? qr.subject.name : '',
          subjectSlug: qr.subject && qr.subject.slug ? qr.subject.slug : '',
          topicName: qr.topic && qr.topic.name ? qr.topic.name : '',
          topicSlug: qr.topic && qr.topic.slug ? qr.topic.slug : '',
        };
      } else {
        existing.timesWrong += 1;
      }
    });

    return {
      sessions: [sessionSummary],
      mistakes: Object.keys(mistakeMap).map(function (k) {
        return mistakeMap[k];
      }),
    };
  }

  /**
   * Sync all pending offline sessions to the server.
   */
  async function syncNow() {
    if (syncing) return { pushed: 0, errors: ['Already syncing'] };
    if (!isOnline()) return { pushed: 0, errors: ['Offline'] };
    if (!idb) return { pushed: 0, errors: ['IDB not available'] };
    if (!api) return { pushed: 0, errors: ['API not available'] };

    syncing = true;
    var pushed = 0;
    var errors = [];

    try {
      var pending = await idb.getPendingSessions();
      if (pending.length === 0) {
        return { pushed: 0, errors: [] };
      }

      // Batch all sessions into one sync call — the server merges by sessionId
      var allSessions = [];
      var allMistakes = [];
      var seenMistakeIds = new Set();

      pending.forEach(function (s) {
        var payload = buildSyncPayload(s);
        allSessions.push.apply(allSessions, payload.sessions);
        payload.mistakes.forEach(function (m) {
          if (!seenMistakeIds.has(m.questionId)) {
            seenMistakeIds.add(m.questionId);
            allMistakes.push(m);
          } else {
            // Merge timesWrong by summing
            for (var i = 0; i < allMistakes.length; i += 1) {
              if (allMistakes[i].questionId === m.questionId) {
                allMistakes[i].timesWrong += m.timesWrong;
                break;
              }
            }
          }
        });
      });

      // Send one sync request
      await api.post('/api/offline/sync', {
        sessions: allSessions,
        mistakes: allMistakes,
      });

      // Mark all as synced
      for (var i = 0; i < pending.length; i += 1) {
        await idb.markSessionSynced(pending[i].sessionId);
        pushed += 1;
      }

      // Update meta
      await idb.setMeta('syncState', { lastSyncAt: new Date().toISOString() });
    } catch (err) {
      errors.push(err.message || 'Unknown sync error');
    } finally {
      syncing = false;
    }

    // Dispatch a custom event so pages can react
    try {
      window.dispatchEvent(
        new CustomEvent('medprep:sync', { detail: { pushed: pushed, errors: errors } })
      );
    } catch {
      /* CustomEvent may not exist in very old browsers */
    }

    return { pushed: pushed, errors: errors };
  }

  async function hasPending() {
    if (!idb) return false;
    try {
      var pending = await idb.getPendingSessions();
      return pending.length > 0;
    } catch {
      return false;
    }
  }

  // ---------- Auto-sync ----------

  function wireAutoSync() {
    if (typeof window === 'undefined' || !window.addEventListener) return;

    window.addEventListener('online', function () {
      hasPending().then(function (has) {
        if (has) syncNow();
      });
    });
  }

  // ---------- Offline indicator ----------

  function registerOfflineIndicator() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('medprep-offline-banner')) return;

    var banner = document.createElement('div');
    banner.id = 'medprep-offline-banner';
    banner.className = 'offline-banner';
    banner.setAttribute('role', 'status');
    banner.hidden = isOnline();
    banner.innerHTML =
      '<span class="offline-banner__dot" aria-hidden="true"></span>' +
      '<span class="offline-banner__text">You are offline — cached quizzes work normally</span>';

    document.body.appendChild(banner);

    window.addEventListener('offline', function () {
      banner.hidden = false;
    });
    window.addEventListener('online', function () {
      banner.hidden = true;
    });
  }

  MedPrep.offline = {
    isOnline: isOnline,
    hasPending: hasPending,
    syncNow: syncNow,
    registerOfflineIndicator: registerOfflineIndicator,
  };

  // Boot on page load
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        registerOfflineIndicator();
        wireAutoSync();
        // Try an initial sync if there are pending items
        hasPending().then(function (has) {
          if (has && isOnline()) syncNow();
        });
      });
    } else {
      registerOfflineIndicator();
      wireAutoSync();
      hasPending().then(function (has) {
        if (has && isOnline()) syncNow();
      });
    }
  }
})();
