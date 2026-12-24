/**
 * public/js/idb.js
 * ---------------------------------------------------------------------------
 * IndexedDB wrapper for MedPrep AI offline support.
 * Exposes `window.MedPrep.idb`.
 *
 * Stores:
 *   bundles   → key: `${subjectSlug}|${topicSlug || '*'}`   value: full bundle
 *   sessions  → key: sessionId                                value: offline session
 *   meta      → key: 'syncState'                              value: { lastSyncAt }
 *
 * Public API:
 *   Bundles:
 *     getBundle(subjectSlug, topicSlug?)   → Promise<Bundle | null>
 *     saveBundle(bundle, subjectSlug, topicSlug?) → Promise<void>
 *     deleteBundle(subjectSlug, topicSlug?)       → Promise<void>
 *     listBundles()                        → Promise<Bundle[]>
 *     hasBundle(subjectSlug, topicSlug?)   → Promise<boolean>
 *
 *   Sessions:
 *     saveSession(session)                 → Promise<void>
 *     getSession(sessionId)                → Promise<Session | null>
 *     getAllSessions()                     → Promise<Session[]>
 *     getPendingSessions()                 → Promise<Session[]>
 *     deleteSession(sessionId)             → Promise<void>
 *     submitOfflineSession(sessionId)      → Promise<Results>
 *     markSessionSynced(sessionId)         → Promise<void>
 *
 *   Meta:
 *     getMeta(key)                         → Promise<any>
 *     setMeta(key, value)                  → Promise<void>
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  var DB_NAME = 'medprep-offline';
  var DB_VERSION = 3;

  var dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') {
        return reject(new Error('IndexedDB is not available in this browser.'));
      }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('bundles')) {
          db.createObjectStore('bundles', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'sessionId' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('cardState')) {
          db.createObjectStore('cardState', { keyPath: 'cardId' });
        }
        if (!db.objectStoreNames.contains('customFlashcards')) {
          db.createObjectStore('customFlashcards', { keyPath: 'id' });
        }
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        dbPromise = null;
        reject(req.error || new Error('Failed to open IndexedDB.'));
      };
    });

    return dbPromise;
  }

  function reqPromise(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error);
      };
    });
  }

  function txGet(storeName, key) {
    return openDb().then(function (db) {
      var tx = db.transaction(storeName, 'readonly');
      return reqPromise(tx.objectStore(storeName).get(key));
    });
  }

  function txGetAll(storeName) {
    return openDb().then(function (db) {
      var tx = db.transaction(storeName, 'readonly');
      return reqPromise(tx.objectStore(storeName).getAll());
    });
  }

  function txPut(storeName, value) {
    return openDb().then(function (db) {
      var tx = db.transaction(storeName, 'readwrite');
      var req = tx.objectStore(storeName).put(value);
      return new Promise(function (resolve, reject) {
        req.onsuccess = function () {
          resolve(value);
        };
        req.onerror = function () {
          reject(req.error);
        };
      });
    });
  }

  function txDelete(storeName, key) {
    return openDb().then(function (db) {
      var tx = db.transaction(storeName, 'readwrite');
      return reqPromise(tx.objectStore(storeName).delete(key));
    });
  }

  function bundleKey(subjectSlug, topicSlug) {
    return subjectSlug + '|' + (topicSlug || '*');
  }

  // ---------- Bundles ----------

  function getBundle(subjectSlug, topicSlug) {
    return txGet('bundles', bundleKey(subjectSlug, topicSlug)).then(function (rec) {
      return rec || null;
    });
  }

  function saveBundle(bundle, subjectSlug, topicSlug) {
    var record = {
      key: bundleKey(subjectSlug, topicSlug),
      subjectSlug: subjectSlug,
      topicSlug: topicSlug || null,
      bundleVersion: bundle.bundleVersion,
      generatedAt: bundle.generatedAt,
      downloadedAt: new Date().toISOString(),
      payload: bundle,
    };
    return txPut('bundles', record);
  }

  function deleteBundle(subjectSlug, topicSlug) {
    return txDelete('bundles', bundleKey(subjectSlug, topicSlug));
  }

  function listBundles() {
    return txGetAll('bundles');
  }

  function hasBundle(subjectSlug, topicSlug) {
    return getBundle(subjectSlug, topicSlug).then(function (b) {
      return Boolean(b);
    });
  }

  // ---------- Sessions ----------

  function saveSession(session) {
    return txPut('sessions', session);
  }

  function getSession(sessionId) {
    return txGet('sessions', sessionId).then(function (rec) {
      return rec || null;
    });
  }

  function getAllSessions() {
    return txGetAll('sessions');
  }

  function getPendingSessions() {
    return getAllSessions().then(function (all) {
      return all.filter(function (s) {
        return s.pendingSync === true;
      });
    });
  }

  function deleteSession(sessionId) {
    return txDelete('sessions', sessionId);
  }

  function markSessionSynced(sessionId) {
    return getSession(sessionId).then(function (s) {
      if (!s) return null;
      s.pendingSync = false;
      s.syncedAt = new Date().toISOString();
      return saveSession(s);
    });
  }

  /**
   * Score an offline session locally using its embedded answers.
   * Saves the results back onto the session, marks pendingSync = true.
   *
   * @param {string} sessionId
   * @returns {Promise<object>} results object matching the API shape
   */
  async function submitOfflineSession(sessionId) {
    var session = await getSession(sessionId);
    if (!session) throw new Error('Offline session not found.');

    var subjectSlug = session.subject && session.subject.slug ? session.subject.slug : null;
    var bundleRecord = subjectSlug
      ? await getBundle(
          subjectSlug,
          session.topic && session.topic.slug ? session.topic.slug : null
        )
      : null;

    // Answers live in the bundle's `answers` array, keyed by questionId.
    var answersMap = {};
    if (bundleRecord && bundleRecord.payload && Array.isArray(bundleRecord.payload.answers)) {
      bundleRecord.payload.answers.forEach(function (a) {
        answersMap[a.questionId] = a;
      });
    }

    var correct = 0;
    var incorrect = 0;
    var unanswered = 0;
    var byTopicMap = {};
    var questionResults = [];

    session.questions.forEach(function (q) {
      var ans = (session.answers || []).find(function (a) {
        return a.questionId === q._id;
      });
      var selected = ans && ans.selected ? ans.selected : null;
      var answerInfo = answersMap[q._id] || null;
      var correctOption = answerInfo ? answerInfo.correctOption : null;
      var explanation = answerInfo ? answerInfo.explanation : '';
      var isCorrect = Boolean(selected && correctOption && selected === correctOption);
      var isUnanswered = !selected;

      if (isCorrect) correct += 1;
      else if (isUnanswered) unanswered += 1;
      else incorrect += 1;

      questionResults.push({
        questionId: q._id,
        selected: selected,
        correctOption: correctOption,
        correct: isCorrect,
        explanation: explanation,
        stem: q.stem,
        options: q.options,
        subject: q.subject,
        topic: q.topic,
      });

      var topicName = q.topic && q.topic.name ? q.topic.name : 'Unknown';
      var topicKey = q.topic && q.topic._id ? String(q.topic._id) : topicName;
      if (!byTopicMap[topicKey]) {
        byTopicMap[topicKey] = {
          topicId: q.topic && q.topic._id ? q.topic._id : null,
          topicName: topicName,
          topicSlug: q.topic && q.topic.slug ? q.topic.slug : null,
          total: 0,
          correct: 0,
        };
      }
      byTopicMap[topicKey].total += 1;
      if (isCorrect) byTopicMap[topicKey].correct += 1;
    });

    var byTopic = Object.keys(byTopicMap).map(function (k) {
      var t = byTopicMap[k];
      t.percentage = t.total > 0 ? Math.round((t.correct / t.total) * 10000) / 100 : 0;
      return t;
    });

    var recommendedTopics = byTopic
      .filter(function (t) {
        return t.total > 0 && t.percentage < 60;
      })
      .sort(function (a, b) {
        return a.percentage - b.percentage;
      })
      .map(function (t) {
        return t.topicName;
      });

    var submittedAt = new Date();
    var startedAt = session.startedAt ? new Date(session.startedAt) : submittedAt;
    var timeUsedSeconds = Math.max(
      0,
      Math.round((submittedAt.getTime() - startedAt.getTime()) / 1000)
    );

    var total = session.questions.length;
    var scorePercentage = total > 0 ? Math.round((correct / total) * 10000) / 100 : 0;

    var results = {
      session: {
        _id: session.sessionId,
        mode: session.mode,
        status: 'submitted',
        subject: session.subject || null,
        difficulty: session.difficulty || 'mixed',
        questionType: session.questionType || 'mixed',
        startedAt: session.startedAt,
        submittedAt: submittedAt.toISOString(),
        durationMinutes: session.durationMinutes || null,
        autoSubmitted: session.autoSubmitted || false,
        totalQuestions: total,
      },
      summary: {
        total: total,
        correct: correct,
        incorrect: incorrect,
        unanswered: unanswered,
        scorePercentage: scorePercentage,
        timeUsedSeconds: timeUsedSeconds,
      },
      byTopic: byTopic,
      recommendedTopics: recommendedTopics,
      questions: questionResults,
    };

    // Save the results into the session, mark pendingSync
    session.status = 'submitted';
    session.submittedAt = submittedAt.toISOString();
    session.results = results;
    session.pendingSync = true;

    await saveSession(session);
    return results;
  }

  // ---------- Meta ----------

  function getMeta(key) {
    return txGet('meta', key).then(function (rec) {
      return rec ? rec.value : null;
    });
  }

  function setMeta(key, value) {
    return txPut('meta', { key: key, value: value });
  }

  // ---------- Flashcard / Note cache helpers (Phase 25) ----------
  // Reads from the bundle payload. Flashcard/note searches iterate over
  // all cached bundles because notes and flashcards are stored per-bundle.

  async function getFlashcards(subjectSlug, topicSlug) {
    var record = await getBundle(subjectSlug, topicSlug);
    if (!record || !record.payload) return [];
    return Array.isArray(record.payload.flashcards) ? record.payload.flashcards : [];
  }

  async function getNotes(subjectSlug, topicSlug) {
    var record = await getBundle(subjectSlug, topicSlug);
    if (!record || !record.payload) return [];
    return Array.isArray(record.payload.revisionNotes) ? record.payload.revisionNotes : [];
  }

  async function getAllCachedFlashcards() {
    var all = await listBundles();
    var result = [];
    all.forEach(function (rec) {
      if (rec.payload && Array.isArray(rec.payload.flashcards)) {
        rec.payload.flashcards.forEach(function (f) {
          result.push({ card: f, bundleKey: rec.key, subjectSlug: rec.subjectSlug });
        });
      }
    });
    return result;
  }

  async function getAllCachedNotes() {
    var all = await listBundles();
    var result = [];
    all.forEach(function (rec) {
      if (rec.payload && Array.isArray(rec.payload.revisionNotes)) {
        rec.payload.revisionNotes.forEach(function (n) {
          result.push({ note: n, bundleKey: rec.key, subjectSlug: rec.subjectSlug });
        });
      }
    });
    return result;
  }

  // ---------- Card state (SM-2) helpers (Phase 26.9) ----------

  function getCardState(cardId) {
    return txGet('cardState', String(cardId)).then(function (rec) {
      return rec || null;
    });
  }

  function saveCardState(state) {
    if (!state || !state.cardId) {
      return Promise.reject(new Error('cardState requires a cardId field.'));
    }
    return txPut('cardState', state);
  }

  function listCardStates() {
    return txGetAll('cardState');
  }

  function deleteCardState(cardId) {
    return txDelete('cardState', String(cardId));
  }

  function clearCardStates() {
    return openDb().then(function (db) {
      var tx = db.transaction('cardState', 'readwrite');
      return reqPromise(tx.objectStore('cardState').clear());
    });
  }

  // ---------- Custom flashcards (Phase 26.10) ----------

  function saveCustomFlashcard(card) {
    if (!card || !card.id) {
      return Promise.reject(new Error('Custom flashcard requires an id field.'));
    }
    return txPut('customFlashcards', card);
  }

  function listCustomFlashcards() {
    return txGetAll('customFlashcards');
  }

  function deleteCustomFlashcard(id) {
    return txDelete('customFlashcards', String(id));
  }

  function clearCustomFlashcards() {
    return openDb().then(function (db) {
      var tx = db.transaction('customFlashcards', 'readwrite');
      return reqPromise(tx.objectStore('customFlashcards').clear());
    });
  }
  // ---------- Expose ----------

  window.MedPrep.idb = {
    getBundle: getBundle,
    saveBundle: saveBundle,
    deleteBundle: deleteBundle,
    listBundles: listBundles,
    hasBundle: hasBundle,

    saveSession: saveSession,
    getSession: getSession,
    getAllSessions: getAllSessions,
    getPendingSessions: getPendingSessions,
    deleteSession: deleteSession,
    submitOfflineSession: submitOfflineSession,
    markSessionSynced: markSessionSynced,

    getMeta: getMeta,
    setMeta: setMeta,

    getCardState: getCardState,
    saveCardState: saveCardState,
    listCardStates: listCardStates,
    deleteCardState: deleteCardState,
    clearCardStates: clearCardStates,

    saveCustomFlashcard: saveCustomFlashcard,
    listCustomFlashcards: listCustomFlashcards,
    deleteCustomFlashcard: deleteCustomFlashcard,
    clearCustomFlashcards: clearCustomFlashcards,

    getFlashcards: getFlashcards,
    getNotes: getNotes,
    getAllCachedFlashcards: getAllCachedFlashcards,
    getAllCachedNotes: getAllCachedNotes,
  };
})();
